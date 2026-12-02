//! Extract verified macOS archives without writing through archive-created symlinks.
use crate::{model::Control, safe_io};
use anyhow::{ensure, Context, Result};
use std::{
    collections::BTreeSet,
    fs,
    io::{Read, Write},
    path::{Component, Path, PathBuf},
};

pub fn bundle(archive: &Path, destination: &Path, control: &Control) -> Result<PathBuf> {
    ensure!(
        fs::read_dir(destination)?.next().is_none(),
        crate::localization::message("errorExtractionDirectoryNotEmpty")
    );
    let mut zip = zip::ZipArchive::new(fs::File::open(archive)?)?;
    ensure!(
        zip.len() <= 100_000,
        crate::localization::message("errorArchiveEntryLimit")
    );
    let mut seen = BTreeSet::new();
    let mut total = 0u64;
    for index in 0..zip.len() {
        control.check()?;
        let entry = zip.by_index(index)?;
        let relative = path(&entry.name()?)?;
        ensure!(
            seen.insert(relative),
            crate::localization::message("errorDuplicateArchivePath")
        );
        total = total
            .checked_add(entry.size())
            .context(crate::localization::message("errorArchiveSize"))?;
        ensure!(
            total <= 4 * 1024 * 1024 * 1024,
            crate::localization::message("errorArchiveSize")
        );
    }
    safe_io::available(destination, total.saturating_mul(2))?;
    let mut links = Vec::new();
    for index in 0..zip.len() {
        control.check()?;
        let mut entry = zip.by_index(index)?;
        let relative = path(&entry.name()?)?;
        if relative.starts_with("__MACOSX") {
            continue;
        }
        let output = destination.join(&relative);
        safe_io::within(destination, &output)?;
        let mode = entry.unix_mode().unwrap_or(0o644);
        if mode & 0o170000 == 0o120000 {
            let mut target = String::new();
            entry.by_ref().take(4097).read_to_string(&mut target)?;
            symlink_target(&relative, &target)?;
            links.push((output, target));
            continue;
        }
        ensure!(
            [0, 0o100000, 0o040000].contains(&(mode & 0o170000)),
            crate::localization::message("errorArchiveEntryType")
        );
        if entry.is_dir() {
            safe_io::private_dir(&output)?;
            continue;
        }
        safe_io::private_dir(
            output
                .parent()
                .context(crate::localization::message("errorArchiveDestination"))?,
        )?;
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&output)?;
        let mut written = 0u64;
        let mut buffer = [0; 65536];
        loop {
            control.check()?;
            let size = entry.read(&mut buffer)?;
            if size == 0 {
                break;
            }
            written += size as u64;
            ensure!(
                written <= entry.size(),
                crate::localization::message("errorArchiveEntrySize")
            );
            file.write_all(&buffer[..size])?;
        }
        ensure!(
            written == entry.size(),
            crate::localization::message("errorTruncatedArchiveEntry")
        );
        file.sync_all()?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&output, fs::Permissions::from_mode(mode & 0o777))?;
        }
    }
    // No further file writes occur after symlinks are created. Every resolved link
    // must remain inside the one app bundle, including chains and directory links.
    #[cfg(unix)]
    for (output, target) in &links {
        control.check()?;
        safe_io::within(destination, output)?;
        safe_io::private_dir(
            output
                .parent()
                .context(crate::localization::message("errorLinkParent"))?,
        )?;
        std::os::unix::fs::symlink(target, output)?;
    }
    #[cfg(not(unix))]
    ensure!(
        links.is_empty(),
        crate::localization::message("errorUnixFilesystemRequired")
    );
    let bundle = destination.join("Open-Git-Control.app").canonicalize()?;
    for (link, _) in links {
        ensure!(
            link.canonicalize().is_ok_and(|p| p.starts_with(&bundle)),
            crate::localization::message("errorAppLinkOutsideBundle")
        );
    }
    Ok(bundle)
}
pub fn path(name: &str) -> Result<PathBuf> {
    ensure!(
        !name.contains(['\\', '\0']) && !name.starts_with('/'),
        crate::localization::message("errorUnsafeArchivePath")
    );
    let path = PathBuf::from(name.trim_end_matches('/'));
    ensure!(
        path.components().all(|c| matches!(c, Component::Normal(_)))
            && (path.starts_with("Open-Git-Control.app") || path.starts_with("__MACOSX")),
        crate::localization::message("errorUnexpectedArchivePath")
    );
    Ok(path)
}
pub fn symlink_target(relative: &Path, target: &str) -> Result<()> {
    ensure!(
        target.len() <= 4096
            && !target.contains(['\\', '\0'])
            && !Path::new(target).is_absolute()
            && !target.is_empty(),
        crate::localization::message("errorUnsafeBundleLink")
    );
    let mut depth = relative
        .parent()
        .context(crate::localization::message("errorLinkPath"))?
        .components()
        .count() as i32;
    for part in Path::new(target).components() {
        match part {
            Component::ParentDir => depth -= 1,
            Component::Normal(_) => depth += 1,
            Component::CurDir => {}
            _ => anyhow::bail!(crate::localization::message("errorUnsafeBundleLink")),
        }
        ensure!(
            depth >= 1,
            crate::localization::message("errorBundleLinkOutsideApp")
        );
    }
    Ok(())
}
