//! 「资源中心 › UP 推荐」：从官网静态 JSON 拉取推荐 / 广告数据。
//!
//! 数据源是站点根目录的 `recommend.json`（手动维护，与官网 recommend.html 共用同一份）。
//! 启动器只读；所有字段都按「缺失 / 坏值安全」处理，避免站点手改出错时整页空白。

use serde::{Deserialize, Serialize};
use std::time::Duration;

/// 推荐数据地址：
/// - `tauri:dev`（debug 构建）走 Vite 开发服务器；`vite.config.ts` 的中间件把
///   `docs/promo/release-page/recommend.json` 映射到 `/recommend.json`，改完 JSON
///   刷新页面即可看到，不需要部署。
/// - 正式构建（release）走官网公网地址。
#[cfg(debug_assertions)]
pub(crate) const RECOMMEND_FEED_URL: &str = "http://127.0.0.1:10002/recommend.json";
#[cfg(not(debug_assertions))]
pub(crate) const RECOMMEND_FEED_URL: &str = "https://pzm.sanyec.top/recommend.json";

const RECOMMEND_REQUEST_TIMEOUT: Duration = Duration::from_secs(8);
const DEFAULT_TITLE: &str = "UP 推荐";
const DEFAULT_SUBTITLE: &str = "工具、视频与创作者内容推荐";
const MAX_ADS: usize = 6;
const MAX_GROUPS: usize = 10;
const MAX_ITEMS_PER_GROUP: usize = 60;
const MAX_TAGS_PER_ITEM: usize = 8;

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UpRecommendFeed {
    #[serde(default)]
    pub(crate) version: u32,
    #[serde(default)]
    pub(crate) updated_at: String,
    #[serde(default)]
    pub(crate) title: String,
    #[serde(default)]
    pub(crate) subtitle: String,
    #[serde(default)]
    pub(crate) ads: Vec<UpRecommendAd>,
    #[serde(default)]
    pub(crate) groups: Vec<UpRecommendGroup>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UpRecommendAd {
    #[serde(default)]
    pub(crate) id: String,
    #[serde(default)]
    pub(crate) title: String,
    #[serde(default)]
    pub(crate) description: String,
    #[serde(default)]
    pub(crate) url: String,
    #[serde(default)]
    pub(crate) image: Option<String>,
    #[serde(default)]
    pub(crate) badge: Option<String>,
    /// 展示用的强调色（blue / violet / cyan / orange / green），前端自行回落。
    #[serde(default)]
    pub(crate) accent: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UpRecommendGroup {
    #[serde(default)]
    pub(crate) id: String,
    #[serde(default)]
    pub(crate) title: String,
    #[serde(default)]
    pub(crate) description: String,
    #[serde(default)]
    pub(crate) items: Vec<UpRecommendItem>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UpRecommendItem {
    #[serde(default)]
    pub(crate) id: String,
    /// github / bilibili / video / web；缺失按 web 处理。
    #[serde(default)]
    pub(crate) kind: String,
    #[serde(default)]
    pub(crate) title: String,
    #[serde(default)]
    pub(crate) description: String,
    #[serde(default)]
    pub(crate) url: String,
    #[serde(default)]
    pub(crate) cover: Option<String>,
    #[serde(default)]
    pub(crate) author: Option<String>,
    #[serde(default)]
    pub(crate) tags: Vec<String>,
    #[serde(default)]
    pub(crate) badge: Option<String>,
    /// 附加信息（视频时长、Star 数等），只展示不解析。
    #[serde(default)]
    pub(crate) meta: Option<String>,
}

/// 去掉首尾空白与不可见控制字符，并按字符数截断（避免手改 JSON 里的超长文本撑破界面）。
fn clipped(value: &str, max_chars: usize) -> String {
    value
        .trim()
        .chars()
        .filter(|ch| !ch.is_control() || matches!(ch, '\n' | '\r' | '\t'))
        .take(max_chars)
        .collect::<String>()
        .trim()
        .to_string()
}

fn optional_clipped(value: Option<String>, max_chars: usize) -> Option<String> {
    value
        .as_deref()
        .map(|value| clipped(value, max_chars))
        .filter(|value| !value.is_empty())
}

/// 只放行 http(s) 链接：推荐数据来自外部 JSON，绝不允许 `javascript:` 等协议进入 webview。
fn http_url(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.chars().count() > 2048 {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    (lower.starts_with("https://") || lower.starts_with("http://")).then(|| trimmed.to_string())
}

/// 图片既可以是绝对 http(s) 地址，也可以是相对站点根目录的路径
/// （如 `ads/0play.jpg`）。相对路径按推荐 JSON 所在地址解析，
/// 这样开发服务器与公网站点可以共用同一份数据。
fn image_url(value: &str, base_url: Option<&str>) -> Option<String> {
    let trimmed = value.trim();
    if let Some(url) = http_url(trimmed) {
        return Some(url);
    }
    if trimmed.is_empty()
        || trimmed.starts_with("//")
        || trimmed.starts_with("data:")
        || trimmed.contains(':')
    {
        return None;
    }
    let base = reqwest::Url::parse(base_url?).ok()?;
    let resolved = base.join(trimmed).ok()?.to_string();
    http_url(&resolved)
}

fn normalize_ad(ad: UpRecommendAd, base_url: Option<&str>) -> Option<UpRecommendAd> {
    let title = clipped(&ad.title, 120);
    if title.is_empty() {
        return None;
    }
    Some(UpRecommendAd {
        id: clipped(&ad.id, 64),
        title,
        description: clipped(&ad.description, 300),
        url: http_url(&ad.url)?,
        image: ad
            .image
            .as_deref()
            .and_then(|value| image_url(value, base_url)),
        badge: optional_clipped(ad.badge, 24),
        accent: optional_clipped(ad.accent, 16).map(|value| value.to_ascii_lowercase()),
    })
}

fn normalize_item(item: UpRecommendItem, base_url: Option<&str>) -> Option<UpRecommendItem> {
    let title = clipped(&item.title, 160);
    if title.is_empty() {
        return None;
    }
    let kind = {
        let kind = clipped(&item.kind, 16).to_ascii_lowercase();
        if kind.is_empty() {
            "web".to_string()
        } else {
            kind
        }
    };
    let tags = item
        .tags
        .into_iter()
        .map(|tag| clipped(&tag, 24))
        .filter(|tag| !tag.is_empty())
        .take(MAX_TAGS_PER_ITEM)
        .collect();
    Some(UpRecommendItem {
        id: clipped(&item.id, 64),
        kind,
        title,
        description: clipped(&item.description, 400),
        url: http_url(&item.url)?,
        cover: item
            .cover
            .as_deref()
            .and_then(|value| image_url(value, base_url)),
        author: optional_clipped(item.author, 80),
        tags,
        badge: optional_clipped(item.badge, 24),
        meta: optional_clipped(item.meta, 80),
    })
}

fn normalize_group(group: UpRecommendGroup, base_url: Option<&str>) -> Option<UpRecommendGroup> {
    let items: Vec<UpRecommendItem> = group
        .items
        .into_iter()
        .filter_map(|item| normalize_item(item, base_url))
        .take(MAX_ITEMS_PER_GROUP)
        .collect();
    if items.is_empty() {
        return None;
    }
    let title = {
        let title = clipped(&group.title, 80);
        if title.is_empty() {
            "推荐".to_string()
        } else {
            title
        }
    };
    Some(UpRecommendGroup {
        id: clipped(&group.id, 64),
        title,
        description: clipped(&group.description, 300),
        items,
    })
}

/// 归一化整份推荐数据：坏条目逐条丢弃，绝不因为一条坏数据让整页空白。
pub(crate) fn normalize_up_recommend_feed(
    feed: UpRecommendFeed,
    base_url: Option<&str>,
) -> UpRecommendFeed {
    let title = {
        let title = clipped(&feed.title, 80);
        if title.is_empty() {
            DEFAULT_TITLE.to_string()
        } else {
            title
        }
    };
    let subtitle = {
        let subtitle = clipped(&feed.subtitle, 300);
        if subtitle.is_empty() {
            DEFAULT_SUBTITLE.to_string()
        } else {
            subtitle
        }
    };
    UpRecommendFeed {
        version: feed.version,
        updated_at: clipped(&feed.updated_at, 40),
        title,
        subtitle,
        ads: feed
            .ads
            .into_iter()
            .filter_map(|ad| normalize_ad(ad, base_url))
            .take(MAX_ADS)
            .collect(),
        groups: feed
            .groups
            .into_iter()
            .filter_map(|group| normalize_group(group, base_url))
            .take(MAX_GROUPS)
            .collect(),
    }
}

pub(crate) async fn fetch_up_recommendations(feed_url: &str) -> Result<UpRecommendFeed, String> {
    let client = reqwest::Client::builder()
        .user_agent(concat!("ProjectZomboidManager/", env!("CARGO_PKG_VERSION")))
        .timeout(RECOMMEND_REQUEST_TIMEOUT)
        .build()
        .map_err(|error| format!("推荐数据客户端初始化失败: {error}"))?;
    let feed = client
        .get(feed_url)
        .send()
        .await
        .map_err(|error| format!("推荐数据访问失败: {error}"))?
        .error_for_status()
        .map_err(|error| format!("推荐数据响应异常: {error}"))?
        .json::<UpRecommendFeed>()
        .await
        .map_err(|error| format!("推荐数据解析失败: {error}"))?;
    Ok(normalize_up_recommend_feed(feed, Some(feed_url)))
}
