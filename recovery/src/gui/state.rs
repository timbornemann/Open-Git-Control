use super::RecoveryWindow;
use ogc_recovery::{
    job,
    model::{Action, Control, Installation, Progress},
};
use semver::Version;
use slint::{ModelRc, SharedString, VecModel};
use std::{path::PathBuf, sync::mpsc::Sender};

pub struct Prepared {
    pub app: Installation,
    pub action: Action,
    pub version: Version,
    pub size: u64,
}
type CatalogResult = Result<(Version, Vec<Version>, bool), anyhow::Error>;
pub enum Event {
    Discovered(Vec<Installation>, Option<usize>),
    Catalog(u32, CatalogResult),
    Chosen(Result<Option<Installation>, anyhow::Error>),
    Prepared(Result<Prepared, anyhow::Error>),
    Progress(Progress),
    Finished(Result<Installation, anyhow::Error>),
    Error(anyhow::Error),
    Prior(u64, bool),
}
pub struct Data {
    pub root: PathBuf,
    pub apps: Vec<Installation>,
    pub selected: Option<usize>,
    pub latest: Option<Version>,
    pub versions: Vec<Version>,
    pub older: Vec<Version>,
    pub page: u32,
    pub prepared: Option<Prepared>,
    pub send: Sender<Event>,
    pub control: Control,
    pub catalog_control: Control,
    last_error: Option<anyhow::Error>,
    prior_context: Option<(PathBuf, PathBuf)>,
    prior_request: u64,
}
impl Data {
    pub fn new(root: PathBuf, send: Sender<Event>) -> Self {
        Self {
            root,
            apps: vec![],
            selected: None,
            latest: None,
            versions: vec![],
            older: vec![],
            page: 0,
            prepared: None,
            send,
            control: Control::default(),
            catalog_control: Control::default(),
            last_error: None,
            prior_context: None,
            prior_request: 0,
        }
    }
    pub fn app(&self) -> Option<&Installation> {
        self.selected.and_then(|i| self.apps.get(i))
    }
}
pub fn tr(w: &RecoveryWindow, key: &str) -> SharedString {
    crate::localization::text(&w.get_language_code(), key).into()
}
pub fn format_path(language: &str, key: &str, path: &str, version: &str) -> SharedString {
    crate::localization::format_message(
        crate::localization::text(language, key),
        &[("path", path), ("version", version)],
    )
    .into()
}
pub fn action(index: i32) -> Action {
    match index {
        1 => Action::Repair,
        2 => Action::Downgrade,
        _ => Action::Update,
    }
}
pub fn target(w: &RecoveryWindow, d: &Data) -> Option<Version> {
    match action(w.get_action()) {
        Action::Update => d.latest.clone(),
        Action::Repair => d.app().and_then(|a| a.version.clone()),
        Action::Downgrade => usize::try_from(w.get_version_index())
            .ok()
            .and_then(|i| d.older.get(i).cloned()),
    }
}
pub fn error(w: &RecoveryWindow, d: &mut Data, detail: anyhow::Error) {
    if detail.is::<ogc_recovery::model::Cancelled>() {
        w.set_error(false);
        w.set_status_key("cancelled".into());
        d.last_error = None;
        w.set_detail("".into());
        return;
    }
    w.set_error(true);
    w.set_status_key("incomplete".into());
    w.set_detail(format!("{detail:#}").into());
    d.last_error = Some(detail);
    w.set_show_details(true);
}
pub fn refresh(w: &RecoveryWindow, d: &mut Data) {
    if w.get_error() {
        if let Some(detail) = &d.last_error {
            w.set_detail(format!("{detail:#}").into());
        }
    }
    let entries = d
        .apps
        .iter()
        .map(|a| {
            let version = a
                .version
                .as_ref()
                .map(ToString::to_string)
                .unwrap_or_else(|| tr(w, "unknownVersionMark").to_string());
            format_path(
                &w.get_language_code(),
                "versionPath",
                &a.target.display().to_string(),
                &version,
            )
        })
        .collect::<Vec<_>>();
    w.set_installations(ModelRc::new(VecModel::from(entries)));
    w.set_installation_index(d.selected.map(|i| i as i32).unwrap_or(-1));
    let selected_version = usize::try_from(w.get_version_index())
        .ok()
        .and_then(|i| d.older.get(i))
        .cloned();
    let app = d.app().cloned();
    d.older = d
        .versions
        .iter()
        .filter(|v| {
            app.as_ref()
                .and_then(|a| a.version.as_ref())
                .is_some_and(|current| *v < current)
        })
        .cloned()
        .collect();
    w.set_versions(ModelRc::new(VecModel::from(
        d.older
            .iter()
            .map(|v| SharedString::from(v.to_string()))
            .collect::<Vec<_>>(),
    )));
    // Restoring an older version always requires an explicit selection.
    w.set_version_index(
        selected_version
            .and_then(|v| d.older.iter().position(|o| o == &v))
            .map(|i| i as i32)
            .unwrap_or(-1),
    );
    if let Some(app) = app {
        w.set_installation_path(app.target.display().to_string().into());
        w.set_profile_path(app.profile.display().to_string().into());
        w.set_installed_version(
            app.version
                .as_ref()
                .map(ToString::to_string)
                .unwrap_or_else(|| tr(w, "unknown").to_string())
                .into(),
        );
        let context = (app.target.clone(), app.profile.clone());
        if d.prior_context.as_ref() != Some(&context) {
            d.prior_context = Some(context);
            d.prior_request += 1;
            w.set_notice_key("".into());
            let request = d.prior_request;
            let root = d.root.clone();
            let tx = d.send.clone();
            let previous_app = app.clone();
            std::thread::spawn(move || {
                let interrupted =
                    job::previous(&root, &previous_app).is_some_and(|j| j.phase != "complete");
                let _ = tx.send(Event::Prior(request, interrupted));
            });
        }
        let version = target(w, d);
        w.set_target_version(
            version
                .as_ref()
                .map(ToString::to_string)
                .unwrap_or_else(|| tr(w, "noVersionMark").to_string())
                .into(),
        );
        w.set_can_review(version.is_some_and(|v| {
            action(w.get_action())
                .validate(app.version.as_ref(), &v)
                .is_ok()
        }));
        if !w.get_error()
            && !w.get_busy()
            && !w.get_confirm()
            && !w.get_complete()
            && w.get_action() == 0
            && app
                .version
                .as_ref()
                .zip(d.latest.as_ref())
                .is_some_and(|(current, latest)| current >= latest)
        {
            w.set_status_key("upToDate".into());
        }
    } else {
        w.set_installed_version(tr(w, "noVersionMark"));
        w.set_target_version(tr(w, "noVersionMark"));
        w.set_can_review(false);
        w.set_notice_key("chooseInstallation".into());
    }
}
fn localized_number(code: &str, number: icu_decimal::input::Decimal) -> String {
    let locale = crate::localization::LANGUAGES
        .iter()
        .find(|lang| lang.code == code)
        .and_then(|lang| lang.locale.parse::<icu_locale_core::Locale>().ok())
        .map(Into::into)
        .unwrap_or_default();
    match icu_decimal::DecimalFormatter::try_new(locale, Default::default()) {
        Ok(formatter) => formatter.format(&number).to_string(),
        Err(_) => number.to_string(),
    }
}

fn download_megabytes(code: &str, bytes: u64) -> String {
    let tenths = bytes / 100_000 + u64::from(bytes % 100_000 >= 50_000);
    let mut amount = icu_decimal::input::Decimal::from(tenths);
    amount.multiply_pow10(-1);
    localized_number(code, amount)
}

pub fn apply(w: &RecoveryWindow, d: &mut Data, event: Event) {
    match event {
        Event::Discovered(apps, explicit) => {
            if d.selected.is_some() || w.get_busy() || w.get_confirm() || w.get_complete() {
                for app in apps {
                    if !d.apps.iter().any(|a| {
                        ogc_recovery::safe_io::key(&a.target)
                            == ogc_recovery::safe_io::key(&app.target)
                    }) {
                        d.apps.push(app);
                    }
                }
                return;
            }
            d.apps = apps;
            d.selected = explicit.or_else(|| (d.apps.len() == 1).then_some(0));
            refresh(w, d);
            if !w.get_error() && (w.get_can_review() || d.latest.is_none() || d.selected.is_none())
            {
                w.set_status_key("chooseVersion".into());
            }
        }
        Event::Catalog(page, result) => {
            w.set_catalog_loading(false);
            match result {
                Ok((latest, versions, more)) => {
                    if page == 1 {
                        d.versions.clear();
                    }
                    d.page = page;
                    d.latest = Some(latest);
                    d.versions.extend(versions);
                    d.versions.sort_by(|a, b| b.cmp(a));
                    d.versions.dedup();
                    w.set_has_more(more);
                    if !w.get_confirm() && !w.get_complete() {
                        refresh(w, d);
                    }
                }
                Err(e) => {
                    if !w.get_busy() {
                        error(w, d, e);
                    }
                }
            }
        }
        Event::Chosen(result) => {
            w.set_busy(false);
            match result {
                Ok(Some(app)) => {
                    let i = d
                        .apps
                        .iter()
                        .position(|a| a.target == app.target)
                        .unwrap_or(d.apps.len());
                    if i == d.apps.len() {
                        d.apps.push(app);
                    } else {
                        d.apps[i] = app;
                    }
                    d.selected = Some(i);
                    refresh(w, d);
                }
                Ok(None) => {}
                Err(e) => error(w, d, e),
            }
        }
        Event::Prepared(result) => {
            w.set_busy(false);
            w.set_can_cancel(false);
            match result {
                Ok(p) => {
                    let installed = p
                        .app
                        .version
                        .as_ref()
                        .map(ToString::to_string)
                        .unwrap_or_else(|| tr(w, "unknown").to_string());
                    let text = crate::localization::format_message(
                        &tr(w, "installationSummary"),
                        &[
                            ("installation", &p.app.target.display().to_string()),
                            ("installed", &installed),
                            ("version", &p.version.to_string()),
                            ("size", &download_megabytes(&w.get_language_code(), p.size)),
                            ("profile", &p.app.profile.display().to_string()),
                        ],
                    );
                    let downgrade = if p.action == Action::Downgrade {
                        tr(w, "downgradeWarning")
                    } else {
                        "".into()
                    };
                    let unknown = if p.app.version.is_none() {
                        tr(w, "unreadableVersion")
                    } else {
                        "".into()
                    };
                    w.set_summary(format!("{text}{downgrade}{unknown}").into());
                    w.set_confirm(true);
                    w.set_status_key("ready".into());
                    w.set_detail("".into());
                    w.set_error(false);
                    d.prepared = Some(p);
                }
                Err(e) => error(w, d, e),
            }
        }
        Event::Progress(p) => {
            let phase = match p.phase {
                "prepare" => "phasePrepare",
                "download" => "phaseDownload",
                "verify" => "phaseVerify",
                "close" | "waiting-for-app" => "phaseClose",
                "backup" => "phaseBackup",
                "install" | "install-wait" => "phaseInstall",
                "verify-installation" => "phaseVerifyInstallation",
                "complete" => "phaseComplete",
                _ => "phaseRecovery",
            };
            let mut status = tr(w, phase).to_string();
            if p.total > 0 {
                let percent =
                    (p.completed.min(p.total) as f64 / p.total as f64 * 100.0).round() as u8;
                status = crate::localization::format_message(
                    &tr(w, "phasePercent"),
                    &[
                        ("phase", &status),
                        (
                            "percent",
                            &localized_number(&w.get_language_code(), percent.into()),
                        ),
                    ],
                );
            }
            w.set_status_key("".into());
            w.set_status(status.into());
            w.set_detail(p.message.render(&w.get_language_code()).into());
            w.set_indeterminate(p.total == 0);
            w.set_progress(if p.total == 0 {
                0.0
            } else {
                (p.completed as f64 / p.total as f64).clamp(0.0, 1.0) as f32
            });
            if matches!(
                p.phase,
                "install" | "install-wait" | "verify-installation" | "complete"
            ) {
                w.set_can_cancel(false);
            }
            w.set_can_force(p.phase == "waiting-for-app");
        }
        Event::Finished(result) => {
            w.set_busy(false);
            w.set_can_cancel(false);
            w.set_can_force(false);
            w.set_confirm(false);
            match result {
                Ok(app) => {
                    let actual_version = app
                        .version
                        .as_ref()
                        .map(ToString::to_string)
                        .unwrap_or_default();
                    if let Some(i) = d.selected {
                        d.apps[i] = app;
                    }
                    d.prior_context = None;
                    refresh(w, d);
                    w.set_target_version(actual_version.into());
                    w.set_complete(true);
                    w.set_status_key("verifiedStatus".into());
                }
                Err(e) => error(w, d, e),
            }
        }
        Event::Error(e) => error(w, d, e),
        Event::Prior(request, interrupted) => {
            if request == d.prior_request {
                w.set_notice_key(
                    if interrupted {
                        "previousIncomplete"
                    } else {
                        ""
                    }
                    .into(),
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn download_sizes_use_the_registered_locale_and_one_decimal_place() {
        assert_eq!(download_megabytes("de", 1_500_000), "1,5");
        assert_eq!(download_megabytes("en", 1_500_000), "1.5");
        assert_eq!(download_megabytes("en", 2_000_000), "2.0");
    }
}
