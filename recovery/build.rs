use std::{collections::BTreeMap, fmt::Write, fs, path::Path};

/// Embed the same registered languages as the desktop app. The standalone
/// updater must still work when the desktop installation is missing or damaged.
fn embed_languages(out_dir: &Path) {
    let root = Path::new("../src/locales");
    let metadata_path = root.join("languages.json");
    println!("cargo:rerun-if-changed={}", metadata_path.display());
    let metadata: serde_json::Map<String, serde_json::Value> =
        serde_json::from_slice(&fs::read(metadata_path).unwrap()).unwrap();
    let mut languages = String::from("pub const LANGUAGES: &[Language] = &[\n");
    let mut lookup = String::from(
        "fn lookup(code: &str, key: &str) -> Option<&'static str> { match (code, key) {\n",
    );
    for (code, data) in metadata {
        let name = data["name"].as_str().expect("Language name");
        let locale = data["locale"].as_str().expect("Formatting locale");
        let aliases: Vec<&str> = data["aliases"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|alias| alias.as_str().expect("Language alias"))
            .collect();
        writeln!(
            &mut languages,
            "Language {{ code: {code:?}, name: {name:?}, locale: {locale:?}, aliases: &{aliases:?} }},"
        )
        .unwrap();
        let path = root.join(&code).join("recovery.json");
        println!("cargo:rerun-if-changed={}", path.display());
        let messages: BTreeMap<String, String> = serde_json::from_slice(
            &fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display())),
        )
        .expect("Recovery message catalog");
        for (key, message) in messages {
            writeln!(&mut lookup, "({code:?}, {key:?}) => Some({message:?}),").unwrap();
        }
    }
    languages.push_str("];\n");
    lookup.push_str("_ => None, } }\n");
    fs::write(out_dir.join("recovery_languages.rs"), languages + &lookup).unwrap();
}
fn main() {
    embed_languages(Path::new(&std::env::var("OUT_DIR").unwrap()));
    let notices = std::path::Path::new("THIRD_PARTY_NOTICES.json");
    if std::env::var("PROFILE").as_deref() == Ok("release") && !notices.is_file() {
        panic!("Generate the pinned Rust dependency notices using scripts/build-recovery.js before a release build");
    }
    let text = std::fs::read_to_string(notices).unwrap_or_default();
    std::fs::write(
        std::path::Path::new(&std::env::var("OUT_DIR").unwrap()).join("RECOVERY_NOTICES.json"),
        text,
    )
    .unwrap();
    println!("cargo:rerun-if-changed=THIRD_PARTY_NOTICES.json");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let rc =
            std::path::Path::new(&std::env::var("OUT_DIR").unwrap()).join("localized-recovery.rc");
        let resources = format!(
            "#define OGC_VERSION_NUMBERS {},{},{},0\n#define OGC_VERSION_TEXT \"{}\"\n1 ICON \"../logo.ico\"\n{}",
            env!("CARGO_PKG_VERSION_MAJOR"), env!("CARGO_PKG_VERSION_MINOR"),
            env!("CARGO_PKG_VERSION_PATCH"), env!("CARGO_PKG_VERSION"),
            include_str!("../packaging/recovery-names.rc")
        );
        fs::write(&rc, resources).unwrap();
        winresource::WindowsResource::new()
            .set_resource_file(rc.to_str().unwrap())
            .compile()
            .expect("Embed the Windows app icon and version");
        println!("cargo:rerun-if-changed=../logo.ico");
    }
    println!("cargo:rerun-if-changed=../src/shared/updateSource.json");
    println!("cargo:rerun-if-changed=ui/recovery.slint");
    println!("cargo:rerun-if-changed=ui/icon.png");
    if std::env::var_os("CARGO_FEATURE_GUI").is_some() {
        slint_build::compile_with_config(
            "ui/recovery.slint",
            slint_build::CompilerConfiguration::new().with_style("fluent".into()),
        )
        .expect("Compile the independent recovery UI");
    }
}
