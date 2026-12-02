pub struct Language {
    pub code: &'static str,
    pub name: &'static str,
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

pub fn message(key: &'static str) -> &'static str {
    let code = LANGUAGES
        .get(ACTIVE_LANGUAGE.load(Ordering::Relaxed))
        .map_or("en", |language| language.code);
    text(code, key)
}

pub fn format_selected(key: &'static str, variables: &[(&str, &str)]) -> String {
    format_message(message(key), variables)
}

pub fn supports_language(code: &str) -> bool {
    LANGUAGES.iter().any(|language| language.code == code)
}

pub fn resolve_language(locale: Option<&str>) -> &'static str {
    let locale = locale.unwrap_or_default().replace('_', "-");
    let base = locale.split('-').next().unwrap_or_default();
    LANGUAGES
        .iter()
        .find(|language| language.code.eq_ignore_ascii_case(&locale))
        .or_else(|| {
            LANGUAGES
                .iter()
                .find(|language| language.code.eq_ignore_ascii_case(base))
        })
        .map_or("en", |language| language.code)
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
        assert_eq!(resolve_language(Some("zz")), "en");
        assert_eq!(text("de", "cancel"), "Abbrechen");
        assert_eq!(text("en", "cancel"), "Cancel");
        assert_eq!(
            format_message("{a} {b} {missing}", &[("a", "{b}"), ("b", "B")]),
            "{b} B {missing}"
        );
    }
}
