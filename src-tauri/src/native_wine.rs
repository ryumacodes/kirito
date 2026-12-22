use super::*;

const RELEASE: &str = "MetalSharp-17-signed-arm64";
const URL: &str = "https://github.com/metalsharp/MetalSharp-Wine/releases/download/v17.0/MetalSharp-Wine-17.0-arm64.zip";
const SHA: &str = "58cf423adc02731d9ab285d2b47c30d16eb6826c834c2f0e4ba512dba08fe6a9";

pub fn enabled() -> bool {
    static ENABLED: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ENABLED.get_or_init(|| {
        cfg!(all(target_os = "macos", target_arch = "aarch64"))
            && Command::new("/usr/bin/sw_vers")
                .arg("-productVersion")
                .output()
                .ok()
                .and_then(|o| String::from_utf8(o.stdout).ok())
                .and_then(|s| s.trim().split('.').next()?.parse::<u32>().ok())
                .is_some_and(|v| v >= 27)
    })
}

fn engine(root: &Path) -> Option<WineEngine> {
    let executable = root.join("MetalSharp-Wine.app/Contents/MacOS/wine");
    if !root
        .join("MetalSharp-Wine.app/Contents/embedded.provisionprofile")
        .is_file()
        || !is_executable(&executable)
        || !is_executable(&root.join("MetalSharp-Wine.app/Contents/MacOS/wineserver"))
    {
        return None;
    }
    Some(WineEngine {
        executable,
        display_name: "MetalSharp Wine 17 · ARM64 + FEX".into(),
        d3d_metal_capable: false,
        native_fex: true,
    })
}

pub fn list(app: &tauri::AppHandle) -> Result<Vec<WineEngine>, String> {
    Ok(engine(&engines_dir(app)?.join(RELEASE))
        .into_iter()
        .collect())
}

pub fn install(app: &tauri::AppHandle) -> Result<Vec<WineEngine>, String> {
    let engines = list(app)?;
    if !engines.is_empty() {
        return Ok(engines);
    }
    let base = engines_dir(app)?;
    ensure_dir(&base)?;
    let archive = base.join(format!("{RELEASE}.zip"));
    if !archive.exists() {
        emit_install_progress(
            app,
            "Wine",
            "Downloading ARM64 Wine + FEX (1.63 GB)",
            Some(1),
            Some(3),
            Some(5),
        );
        download_file(URL, &archive)?;
    }
    emit_install_progress(
        app,
        "Wine",
        "Verifying ARM64 Wine",
        Some(2),
        Some(3),
        Some(65),
    );
    if let Err(e) = verify_sha256(&archive, SHA) {
        let _ = fs::remove_file(&archive);
        return Err(e);
    }
    let stage = base.join(format!(".native-{}", Uuid::new_v4()));
    ensure_dir(&stage)?;
    emit_install_progress(
        app,
        "Wine",
        "Installing ARM64 Wine + FEX",
        Some(3),
        Some(3),
        Some(80),
    );
    let result = (|| {
        let status = Command::new("/usr/bin/ditto")
            .args(["-x", "-k"])
            .arg(&archive)
            .arg(&stage)
            .status()
            .map_err(|e| e.to_string())?;
        let root = &stage;
        if !status.success() || engine(root).is_none() {
            return Err("Incomplete ARM64 Wine release".to_string());
        }
        let signed = Command::new("/usr/bin/codesign")
            .args(["--verify", "--strict"])
            .arg(stage.join("MetalSharp-Wine.app"))
            .status()
            .map_err(|e| e.to_string())?;
        if !signed.success() {
            return Err("ARM64 Wine signature validation failed".into());
        }
        fs::rename(root, base.join(RELEASE)).map_err(|e| e.to_string())
    })();
    let _ = fs::remove_dir_all(stage);
    result?;
    let _ = fs::remove_file(archive);
    list(app)
}
