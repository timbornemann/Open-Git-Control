use crate::model::{Installation, Kind};
use anyhow::{ensure, Result};
use std::fs;

/// Official installers may remove unowned files inside their program folder.
/// Protect embedded repositories and redirected Windows directories explicitly.
pub fn protect(app: &Installation) -> Result<()> {
    if app.kind == Kind::Appimage || !app.target.exists() {
        return Ok(());
    }
    #[cfg(windows)]
    if let Some(windows) = std::env::var_os("SystemRoot") {
        let system = std::path::PathBuf::from(windows).canonicalize()?;
        ensure!(
            !app.target.starts_with(system),
            crate::localization::message("errorWindowsSystemFolder")
        );
    }
    let mut pending = vec![app.target.clone()];
    let mut count = 0u64;
    while let Some(directory) = pending.pop() {
        ensure!(
            !(directory.join("HEAD").is_file()
                && directory.join("objects").is_dir()
                && (directory.join("refs").is_dir() || directory.join("packed-refs").is_file())),
            crate::localization::format_selected(
                "errorBareRepository",
                &[("directory", &directory.display().to_string())]
            )
        );
        count += 1;
        ensure!(
            count <= 100_000,
            crate::localization::message("errorInspectionDirectoryLimit")
        );
        for entry in fs::read_dir(directory)? {
            let entry = entry?;
            let path = entry.path();
            ensure!(
                !entry
                    .file_name()
                    .to_string_lossy()
                    .eq_ignore_ascii_case("settings.json"),
                crate::localization::format_selected(
                    "errorProfileInsideInstallation",
                    &[("path", &path.display().to_string())]
                )
            );
            ensure!(
                !entry
                    .file_name()
                    .to_string_lossy()
                    .eq_ignore_ascii_case(".git"),
                crate::localization::format_selected(
                    "errorRepositoryInsideInstallation",
                    &[("path", &path.display().to_string())]
                )
            );
            let metadata = fs::symlink_metadata(&path)?;
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                ensure!(
                    metadata.file_attributes() & 0x400 == 0,
                    crate::localization::format_selected(
                        "errorRedirectedInstallationEntry",
                        &[("path", &path.display().to_string())]
                    )
                );
            }
            if metadata.is_dir() && !metadata.file_type().is_symlink() {
                pending.push(path);
            }
        }
    }
    Ok(())
}
