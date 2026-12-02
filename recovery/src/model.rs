use anyhow::{bail, Result};
use semver::Version;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

pub const APP_ID: &str = "com.opengitcontrol.app";
pub const PRODUCT: &str = "Open-Git-Control";

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Windows,
    Macos,
    Appimage,
    Deb,
}
impl Kind {
    pub fn platform(self) -> &'static str {
        match self {
            Self::Windows => "windows",
            Self::Macos => "macos",
            Self::Appimage | Self::Deb => "linux",
        }
    }
    pub fn suffix(self) -> &'static str {
        match self {
            Self::Windows => "win-x64.exe",
            Self::Macos => "mac-x64.zip",
            Self::Appimage => "linux-x86_64.AppImage",
            Self::Deb => "linux-amd64.deb",
        }
    }
    pub fn main_executable(self, target: &Path) -> PathBuf {
        match self {
            Self::Windows => target.join("Open-Git-Control.exe"),
            Self::Macos => target.join("Contents/MacOS/Open-Git-Control"),
            Self::Appimage => target.to_owned(),
            Self::Deb => target.join("open-git-control"),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Installation {
    pub schema: u32,
    pub app_id: String,
    pub target: PathBuf,
    pub profile: PathBuf,
    pub kind: Kind,
    pub version: Option<Version>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_identity: Option<ImageIdentity>,
}
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImageIdentity {
    pub size: u64,
    pub modified_at_ms: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Update,
    Repair,
    Downgrade,
}
impl Action {
    pub fn validate(self, current: Option<&Version>, target: &Version) -> Result<()> {
        match (self, current) {
            (Self::Repair, Some(version)) if version == target => Ok(()),
            (Self::Repair, _) => bail!(crate::localization::message("errorExactVersionRequired")),
            (Self::Update, Some(version)) if target <= version => {
                bail!(crate::localization::message("errorNoNewerVersion"))
            }
            (Self::Downgrade, Some(version)) if target >= version => {
                bail!(crate::localization::message("errorOlderVersionRequired"))
            }
            (Self::Downgrade, None) => {
                bail!(crate::localization::message("errorUnknownInstalledVersion"))
            }
            _ => Ok(()),
        }
    }
}

#[derive(Clone, Default)]
pub struct Control {
    pub cancel: Arc<AtomicBool>,
    pub force_close: Arc<AtomicBool>,
}
#[derive(Debug)]
pub struct Cancelled;

impl std::fmt::Display for Cancelled {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        crate::localization::message("errorCancelled").fmt(formatter)
    }
}
impl std::error::Error for Cancelled {}

impl Control {
    pub fn check(&self) -> Result<()> {
        if self.cancel.load(Ordering::SeqCst) {
            return Err(Cancelled.into());
        }
        Ok(())
    }
}

#[derive(Clone, Debug)]
pub enum ProgressMessage {
    Text(String),
    Catalog {
        key: &'static str,
        error: Option<String>,
    },
}

impl ProgressMessage {
    pub fn render(&self, language: &str) -> String {
        match self {
            Self::Text(value) => value.clone(),
            Self::Catalog { key, error } => {
                let template = crate::localization::text(language, key);
                match error {
                    Some(error) => {
                        crate::localization::format_message(template, &[("error", error)])
                    }
                    None => template.to_owned(),
                }
            }
        }
    }
}

impl std::fmt::Display for ProgressMessage {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.render(crate::localization::selected_language()))
    }
}

#[derive(Clone, Debug)]
pub struct Progress {
    pub phase: &'static str,
    pub completed: u64,
    pub total: u64,
    pub message: ProgressMessage,
}
impl Progress {
    pub fn phase(phase: &'static str, key: &'static str) -> Self {
        Self::with_detail(phase, key, None)
    }

    pub fn with_detail(phase: &'static str, key: &'static str, error: Option<String>) -> Self {
        Self {
            phase,
            completed: 0,
            total: 0,
            message: ProgressMessage::Catalog { key, error },
        }
    }
}
pub type Report = dyn Fn(Progress) + Send + Sync;
