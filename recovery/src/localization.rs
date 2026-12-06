pub struct Language {
    pub code: &'static str,
    pub name: &'static str,
    pub locale: &'static str,
    aliases: &'static [&'static str],
}

include!(concat!(env!("OUT_DIR"), "/recovery_languages.rs"));

use std::sync::atomic::{AtomicUsize, Ordering};

// Recovery has one CLI or one window. Background jobs use its selected language.
static ACTIVE_LANGUAGE: AtomicUsize = AtomicUsize::new(usize::MAX);

pub fn select_language(code: &str) {
    let index = LANGUAGES
        .iter()
        .position(|language| language.code == code)
        .unwrap_or(usize::MAX);
    ACTIVE_LANGUAGE.store(index, Ordering::Relaxed);
}

pub fn selected_language() -> &'static str {
    LANGUAGES
        .get(ACTIVE_LANGUAGE.load(Ordering::Relaxed))
        .map_or("en", |language| language.code)
}

/// Keep the key and its values until an error is displayed. An open recovery
/// window can change languages while a request or its diagnostic is still visible.
#[derive(Debug)]
pub struct LocalizedMessage {
    key: &'static str,
    variables: Vec<(&'static str, String)>,
}

pub fn message(key: &'static str) -> LocalizedMessage {
    LocalizedMessage {
        key,
        variables: Vec::new(),
    }
}

pub fn format_selected(key: &'static str, variables: &[(&'static str, &str)]) -> LocalizedMessage {
    LocalizedMessage {
        key,
        variables: variables
            .iter()
            .map(|(name, value)| (*name, (*value).to_owned()))
            .collect(),
    }
}

impl std::fmt::Display for LocalizedMessage {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let template = text(selected_language(), self.key);
        if self.variables.is_empty() {
            return formatter.write_str(template);
        }
        let variables: Vec<_> = self
            .variables
            .iter()
            .map(|(name, value)| (*name, value.as_str()))
            .collect();
        formatter.write_str(&format_message(template, &variables))
    }
}

pub fn supports_language(code: &str) -> bool {
    LANGUAGES.iter().any(|language| language.code == code)
}

pub fn resolve_language(locale: Option<&str>) -> &'static str {
    let locale = locale.unwrap_or_default().replace('_', "-");
    let mut tag = locale.split(['.', '@']).next().unwrap_or_default();
    loop {
        if let Some(language) = LANGUAGES.iter().find(|language| {
            language.code.eq_ignore_ascii_case(tag)
                || language
                    .aliases
                    .iter()
                    .any(|alias| alias.eq_ignore_ascii_case(tag))
        }) {
            return language.code;
        }
        let Some((parent, _)) = tag.rsplit_once('-') else {
            return "en";
        };
        tag = parent;
    }
}

#[cfg(feature = "gui")]
pub fn next_language(code: &str) -> &'static Language {
    let index = LANGUAGES
        .iter()
        .position(|language| language.code == code)
        .unwrap_or(0);
    &LANGUAGES[(index + 1) % LANGUAGES.len()]
}

pub fn text<'k>(code: &str, key: &'k str) -> &'k str {
    lookup(code, key)
        .or_else(|| lookup("en", key))
        .unwrap_or(key)
}

/// Substitute only placeholders in the template. Paths and other inserted
/// values may contain braces and must be preserved verbatim.
pub fn format_message(mut template: &str, variables: &[(&str, &str)]) -> String {
    let mut result = String::with_capacity(template.len());
    while let Some((before, after)) = template.split_once('{') {
        result.push_str(before);
        if let Some((key, rest)) = after.split_once('}') {
            if let Some((_, value)) = variables.iter().find(|(name, _)| *name == key) {
                result.push_str(value);
                template = rest;
                continue;
            }
        }
        result.push('{');
        template = after;
    }
    result.push_str(template);
    result
}

#[cfg(all(test, feature = "gui"))]
mod tests {
    use super::*;
    #[test]
    fn catalogs_follow_the_registered_language_and_preserve_placeholder_values() {
        assert_eq!(resolve_language(Some("de-DE")), "de");
        assert_eq!(resolve_language(Some("en_US")), "en");
        for locale in ["zh_CN.UTF-8", "zh-Hans", "zh-Hans-SG", "zh"] {
            assert_eq!(resolve_language(Some(locale)), "zh-CN");
        }
        assert_eq!(text("zh-CN", "cancel"), "取消");
        for locale in ["es", "es-419", "es-ES", "es_MX.UTF-8", "es-AR"] {
            assert_eq!(resolve_language(Some(locale)), "es");
        }
        assert_eq!(text("es", "cancel"), "Cancelar");
        assert_eq!(resolve_language(Some("zz")), "en");
        assert_eq!(text("de", "cancel"), "Abbrechen");
        assert_eq!(text("en", "cancel"), "Cancel");
        assert_eq!(
            format_message("{a} {b} {missing}", &[("a", "{b}"), ("b", "B")]),
            "{b} B {missing}"
        );
    }
}
