#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod cli;
#[cfg(feature = "gui")]
mod gui;
use anyhow::Result;
use ogc_recovery::{installation, localization, safe_io, shortcuts};

fn main() {
    // Select the language before validation so invalid arguments can be explained in that language.
    let arguments: Vec<_> = std::env::args_os().skip(1).collect();
    let preferred = arguments
        .windows(2)
        .filter(|pair| pair[0] == "--language")
        .filter_map(|pair| pair[1].to_str())
        .rfind(|code| localization::supports_language(code));
    let locale = sys_locale::get_locale();
    localization::select_language(localization::resolve_language(
        preferred.or(locale.as_deref()),
    ));
    if let Err(error) = run() {
        eprintln!("{}: {error:#}", localization::message("appTitle"));
        #[cfg(feature = "gui")]
        {
            let silent = std::env::args_os().skip(1).any(|arg| {
                [
                    "--register-only",
                    "--inspect-only",
                    "--licenses",
                    "--smoke-test",
                ]
                .iter()
                .any(|flag| arg == *flag)
            });
            if !silent {
                let _ = rfd::MessageDialog::new()
                    .set_title(localization::text(
                        localization::selected_language(),
                        "appTitle",
                    ))
                    .set_description(format!(
                        "{}\n\n{error:#}",
                        localization::message("startupFailure")
                    ))
                    .set_level(rfd::MessageLevel::Error)
                    .show();
            }
        }
        std::process::exit(1);
    }
}
fn run() -> Result<()> {
    let options = cli::Options::parse(std::env::args_os().skip(1))?;
    if options.licenses {
        println!(
            "{}",
            ogc_recovery::licenses::license_text(localization::selected_language())
        );
        return Ok(());
    }
    if options.inspect_only {
        let app = installation::inspect(
            options.installation.as_ref().unwrap(),
            options.profile.as_deref(),
            None,
        )?;
        println!("{}", serde_json::to_string(&app)?);
        return Ok(());
    }
    if options.smoke_test {
        #[cfg(feature = "gui")]
        return gui::smoke();
        #[cfg(not(feature = "gui"))]
        anyhow::bail!(crate::localization::message("errorGuiUnavailable"));
    }
    let root = safe_io::root()?;
    // The launched executable must survive replacing or removing the app folder.
    // Versioned copies remain available after a downgrade to pre-recovery releases.
    let helper = shortcuts::stage(&root)?;
    if std::env::current_exe()?.canonicalize()? != helper.canonicalize()? {
        ogc_recovery::platform::command(helper)
            .args(std::env::args_os().skip(1))
            .spawn()?;
        return Ok(());
    }
    if options.register_only {
        let app = installation::resolve(
            &root,
            options.installation.as_ref().unwrap(),
            options.profile.as_deref(),
            None,
        )?;
        return shortcuts::register(&root, &app, &helper);
    }
    #[cfg(feature = "gui")]
    return gui::run(options, root);
    #[cfg(not(feature = "gui"))]
    anyhow::bail!(crate::localization::message("errorGuiUnavailable"));
}
