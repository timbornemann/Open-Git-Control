use crate::safe_io;
#[cfg(windows)]
use anyhow::ensure;
use anyhow::Result;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::{io::Write, path::Path};
const THIRD_PARTY_NOTICES: &str = include_str!(concat!(env!("OUT_DIR"), "/RECOVERY_NOTICES.json"));
const LICENSE: &str = include_str!("../../LICENSE");

#[derive(Deserialize)]
#[serde(untagged)]
enum NoticeSection {
    Original(String),
    Label {
        key: String,
        #[serde(default)]
        variables: BTreeMap<String, String>,
    },
}

fn render_notices(language: &str, data: &str) -> String {
    use crate::localization::{format_message, text};
    let mut output = String::new();
    for section in
        serde_json::from_str::<Vec<NoticeSection>>(data).expect("Bundled dependency notices")
    {
        match section {
            NoticeSection::Original(original) => output.push_str(&original),
            NoticeSection::Label { key, variables } => {
                let values: Vec<_> = variables
                    .iter()
                    .map(|(key, value)| (key.as_str(), value.as_str()))
                    .collect();
                output.push_str(&format_message(text(language, &key), &values));
            }
        }
        output.push('\n');
    }
    output
}

pub fn license_text(language: &str) -> String {
    use crate::localization::{format_message, text};
    let header = format_message(
        text(language, "licenseHeader"),
        &[
            ("name", text(language, "appTitle")),
            ("url", "https://github.com/timbornemann/Open-Git-Control"),
        ],
    );
    let notices = if THIRD_PARTY_NOTICES.is_empty() {
        text(language, "licenseDevelopment").to_owned()
    } else {
        render_notices(language, THIRD_PARTY_NOTICES)
    };
    format!("{header}\n\n{LICENSE}\n\n{notices}")
}

pub fn show(root: &Path) -> Result<()> {
    let directory = root.join("licenses").join(env!("CARGO_PKG_VERSION"));
    safe_io::private_dir(&directory)?;
    let file = directory.join("Recovery-Licenses.txt");
    safe_io::within(root, &file)?;
    let mut temporary = tempfile::NamedTempFile::new_in(&directory)?;
    temporary.write_all(license_text(crate::localization::selected_language()).as_bytes())?;
    temporary.as_file().sync_all()?;
    temporary.persist(&file).map_err(|e| e.error)?;
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let value: Vec<u16> = file.as_os_str().encode_wide().chain(Some(0)).collect();
        let verb: Vec<u16> = "open".encode_utf16().chain(Some(0)).collect();
        let result = unsafe {
            windows_sys::Win32::UI::Shell::ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                value.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                1,
            )
        };
        ensure!(
            result as isize > 32,
            crate::localization::format_selected(
                "errorLicenseOpen",
                &[("file", &file.display().to_string())]
            )
        );
    }
    #[cfg(target_os = "macos")]
    {
        crate::platform::command("/usr/bin/open")
            .arg(&file)
            .spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        crate::platform::command("/usr/bin/xdg-open")
            .arg(&file)
            .spawn()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn translates_our_labels_and_preserves_original_license_text_and_values() {
        let sections = r#"[{"key":"dependencyLicense","variables":{"license":"MIT OR {license}"}}, "License: {license}\r\nCopyright notice.", {"key":"dependencyLicenseIncluded"}]"#;
        assert_eq!(
            render_notices("de", sections),
            "Lizenz: MIT OR {license}\nLicense: {license}\r\nCopyright notice.\nLizenz: Siehe beiliegenden Lizenztext\n"
        );
    }
}
