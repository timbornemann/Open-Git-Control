use anyhow::{bail, ensure, Context, Result};
use std::path::PathBuf;

#[derive(Default, Debug)]
pub struct Options {
    pub installation: Option<PathBuf>,
    pub profile: Option<PathBuf>,
    pub language: Option<String>,
    pub register_only: bool,
    pub smoke_test: bool,
    pub inspect_only: bool,
    pub licenses: bool,
}
impl Options {
    pub fn parse(args: impl IntoIterator<Item = std::ffi::OsString>) -> Result<Self> {
        let mut options = Self::default();
        let mut args = args.into_iter();
        while let Some(argument) = args.next() {
            let flag = argument
                .to_str()
                .context(crate::localization::message("errorInvalidOption"))?;
            match flag {
                "--installation" => {
                    ensure!(
                        options.installation.is_none(),
                        crate::localization::message("errorDuplicateInstallation")
                    );
                    options.installation = Some(
                        args.next()
                            .context(crate::localization::message("errorMissingInstallation"))?
                            .into(),
                    );
                }
                "--profile" => {
                    ensure!(
                        options.profile.is_none(),
                        crate::localization::message("errorDuplicateProfile")
                    );
                    options.profile = Some(
                        args.next()
                            .context(crate::localization::message("errorMissingProfile"))?
                            .into(),
                    );
                }
                "--language" => {
                    let value = args
                        .next()
                        .context(crate::localization::message("errorMissingLanguage"))?;
                    let value = value
                        .to_str()
                        .context(crate::localization::message("errorInvalidLanguage"))?;
                    ensure!(
                        crate::localization::supports_language(value),
                        crate::localization::format_selected(
                            "errorLanguageChoices",
                            &[(
                                "languages",
                                &crate::localization::LANGUAGES
                                    .iter()
                                    .map(|language| language.code)
                                    .collect::<Vec<_>>()
                                    .join(", ")
                            )]
                        )
                    );
                    options.language = Some(value.into());
                }
                "--register-only" => options.register_only = true,
                "--smoke-test" => options.smoke_test = true,
                "--inspect-only" => options.inspect_only = true,
                "--licenses" => options.licenses = true,
                _ => bail!(crate::localization::format_selected(
                    "errorUnknownOption",
                    &[("flag", flag)]
                )),
            }
        }
        if options.register_only || options.inspect_only {
            ensure!(
                options.installation.is_some(),
                crate::localization::message("errorInstallationRequired")
            );
        }
        for path in [&options.installation, &options.profile]
            .into_iter()
            .flatten()
        {
            ensure!(
                path.is_absolute(),
                crate::localization::message("errorAbsolutePath")
            );
        }
        Ok(options)
    }
}
