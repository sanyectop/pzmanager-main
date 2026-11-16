use std::fs;

fn main() {
    // 左下角 build 编号水印：从 build-stamp.toml 读开关与内容，以编译期环境变量
    // 注入（src/build_stamp.rs 用 option_env! 读取）。改这个文件会触发重编译。
    println!("cargo:rerun-if-changed=build-stamp.toml");
    let (enabled, text) = fs::read_to_string("build-stamp.toml")
        .map(|content| parse_build_stamp(&content))
        .unwrap_or_else(|_| {
            // 配置文件缺失 = 水印关闭，不影响正常构建。
            (false, String::new())
        });
    println!("cargo:rustc-env=PZM_BUILD_STAMP_ENABLED={enabled}");
    // 水印只画一行，把配置里可能出现的换行压成空格。
    println!(
        "cargo:rustc-env=PZM_BUILD_STAMP_TEXT={}",
        text.replace(['\r', '\n'], " ")
    );
    tauri_build::build()
}

/// 极简 key = value 解析：`enabled = true/false`；`text = "任意内容"`（引号可省略）。
/// 不为此引入 toml 依赖；解析不到的行直接忽略。
fn parse_build_stamp(content: &str) -> (bool, String) {
    let mut enabled = false;
    let mut text = String::new();
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let value = value.trim();
        let unquoted = value
            .strip_prefix('"')
            .and_then(|rest| rest.strip_suffix('"'))
            .unwrap_or(value);
        match key.trim() {
            "enabled" => enabled = unquoted.eq_ignore_ascii_case("true"),
            "text" => text = unquoted.to_string(),
            _ => {}
        }
    }
    (enabled, text)
}
