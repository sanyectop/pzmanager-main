/** 资源中心 › UP 推荐：顶部广告位 + 下方手动维护的工具 / 视频链接。
 *  数据来自官网静态 JSON（Rust 命令 fetch_up_recommendations），比官网页面更紧凑。 */
import { Badge, Box, Button, HStack, Stack, Text } from "@chakra-ui/react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import { EmptyState, ScrollingLabel, SkeletonGate, SkeletonList } from "./common";
import { ExternalArrowIcon } from "./icons";
import type { ToastKind, UpRecommendAd, UpRecommendFeed, UpRecommendGroup, UpRecommendItem } from "../app/types";

/** 同一会话里切走再切回时先显示缓存，避免每次都等网络；刷新按钮会强制重拉。 */
const FEED_CACHE_MS = 5 * 60 * 1000;
let cachedFeed: UpRecommendFeed | null = null;
let cachedAt = 0;

const ACCENT_CLASSES = ["blue", "violet", "cyan", "orange", "green"] as const;

const KIND_META: Record<string, { label: string; className: string }> = {
  github: { label: "GitHub", className: "pz-up-kind-github" },
  bilibili: { label: "B 站", className: "pz-up-kind-bilibili" },
  video: { label: "视频", className: "pz-up-kind-video" },
  web: { label: "链接", className: "pz-up-kind-web" },
};

function kindMeta(kind: string) {
  return KIND_META[kind] ?? KIND_META.web;
}

/** UP 推荐的广告底线：不写进应用本体、不干扰使用、不做弹窗/牛皮癣。 */
const UP_PRINCIPLES = [
  {
    title: "广告不写进应用本体",
    description: "广告只出现在 UP 推荐页，不写进启动器主界面，也不注入游戏。",
  },
  {
    title: "不干扰正常使用",
    description: "不遮挡、不拦截、不改启动流程，关掉页面就没有广告。",
  },
  {
    title: "拒绝弹窗与牛皮癣",
    description: "永远不做弹窗、开屏、悬浮窗或倒计时关闭式广告。",
  },
  {
    title: "推广明确标注",
    description: "广告始终标「广告」，与手动整理的内容分开。",
  },
] as const;

export function UpRecommendPage({
  onToast,
}: {
  onToast: (message: string, kind?: ToastKind) => void;
}) {
  const [feed, setFeed] = useState<UpRecommendFeed | null>(cachedFeed);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  async function load() {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await invoke<UpRecommendFeed>("fetch_up_recommendations");
      if (requestId !== requestIdRef.current) {
        return;
      }
      cachedFeed = next;
      cachedAt = Date.now();
      setFeed(next);
    } catch (loadError: unknown) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    if (!cachedFeed || Date.now() - cachedAt > FEED_CACHE_MS) {
      void load();
    }
  }, []);

  async function openLink(url: string) {
    try {
      await openUrl(url);
    } catch (openError: unknown) {
      onToast(openError instanceof Error ? openError.message : String(openError), "error");
    }
  }

  const hasContent = Boolean(feed && (feed.ads.length > 0 || feed.groups.length > 0));

  return (
    <Box className="pz-panel pz-up-recommend-page" bg="white" borderColor="gray.200" borderRadius="md" borderWidth="1px" overflow="hidden">
      <Box className="pz-panel-header" borderBottomColor="gray.200" borderBottomWidth="1px" p={{ base: "4", md: "5" }}>
        <HStack align="start" gap="3" justify="space-between" wrap="wrap">
          <Box minW="0">
            <Text color="gray.900" fontSize="lg" fontWeight="700">
              {feed?.title || "UP 推荐"}
            </Text>
            <Text color="gray.500" fontSize="xs" mt="1">
              {feed?.subtitle || "工具、视频与创作者内容推荐；广告位用于支持启动器维护。"}
            </Text>
            {feed?.updatedAt ? (
              <Text color="gray.400" fontSize="xs" mt="1">
                数据更新于 {feed.updatedAt}
              </Text>
            ) : null}
          </Box>
          <HStack gap="2" wrap="wrap">
            <Button
              onClick={() => void openLink("https://pzm.sanyec.top/recommend")}
              size="sm"
              variant="ghost"
            >
              在官网查看
              <ExternalArrowIcon />
            </Button>
            <Button loading={loading} onClick={() => void load()} size="sm" variant="outline">
              刷新
            </Button>
          </HStack>
        </HStack>
      </Box>

      <Box className="pz-up-recommend-list">
        <SkeletonGate
          loading={loading && !feed}
          skeleton={<SkeletonList rows={6} thumb="icon" />}
        >
          {error && !feed ? (
            <Stack align="start" gap="3" p="4">
              <EmptyState text={`UP 推荐加载失败：${error}`} />
              <Button onClick={() => void load()} size="sm" variant="outline">
                重试
              </Button>
            </Stack>
          ) : hasContent && feed ? (
            <>
              {feed.ads.length > 0 && (
                <Box className="pz-up-ad-section">
                  <HStack align="baseline" gap="2" justify="space-between" mb="2">
                    <Text className="pz-up-section-title">推广位</Text>
                    <Text color="gray.400" fontSize="xs">
                      广告 / 推广 · 点击跳转外部
                    </Text>
                  </HStack>
                  <Box className="pz-up-ad-grid">
                    {feed.ads.map((ad, index) => (
                      <AdCard
                        ad={ad}
                        accent={ad.accent ?? ACCENT_CLASSES[index % ACCENT_CLASSES.length]}
                        key={ad.id || `ad-${index}`}
                        onOpen={() => void openLink(ad.url)}
                      />
                    ))}
                  </Box>
                </Box>
              )}

              {feed.groups.map((group, index) => (
                <RecommendGroup
                  group={group}
                  key={group.id || group.title}
                  onOpen={openLink}
                  order={index}
                />
              ))}

              {error ? (
                <Text color="orange.700" fontSize="xs" mt="3">
                  刷新失败，当前显示的是上次加载的缓存：{error}
                </Text>
              ) : null}
              <Text className="pz-up-recommend-footnote">
                内容由站点维护者手动更新；推荐每 5 秒自动切换一项，悬停或点箭头可手动浏览。
                点击链接将在系统浏览器中打开。广告位与推荐不代表 Project Zomboid 官方立场。
              </Text>

              <Box className="pz-up-principles">
                <HStack align="center" gap="2">
                  <Text className="pz-up-section-title">推荐底线</Text>
                  <Badge colorPalette="green" size="sm" variant="subtle">
                    承诺
                  </Badge>
                </HStack>
                <Text className="pz-up-principles-sub">
                  UP 推荐里的广告位遵守以下承诺：
                </Text>
                <Stack gap="2" mt="3">
                  {UP_PRINCIPLES.map((principle) => (
                    <HStack align="start" gap="2" key={principle.title}>
                      <Box className="pz-up-principle-mark">✓</Box>
                      <Box minW="0">
                        <Text className="pz-up-principle-title">{principle.title}</Text>
                        <Text className="pz-up-principle-desc">{principle.description}</Text>
                      </Box>
                    </HStack>
                  ))}
                </Stack>
                <Text className="pz-up-principle-promise">
                  不点广告也完全不影响使用；关掉 UP 推荐页就没有任何广告。
                </Text>
              </Box>
            </>
          ) : (
            <EmptyState text="暂无推荐内容。" />
          )}
        </SkeletonGate>
      </Box>
    </Box>
  );
}

function AdCard({
  ad,
  accent,
  onOpen,
}: {
  ad: UpRecommendAd;
  accent: string;
  onOpen: () => void;
}) {
  const safeAccent = (ACCENT_CLASSES as readonly string[]).includes(accent) ? accent : "blue";
  const [imageFailed, setImageFailed] = useState(false);
  const image = ad.image && !imageFailed ? ad.image : null;
  return (
    <Box
      aria-label={`广告：${ad.title}`}
      as="button"
      className={`pz-up-ad-card pz-up-accent-${safeAccent}${image ? " pz-up-ad-has-image" : ""}`}
      onClick={onOpen}
      title={ad.description || ad.title}
    >
      {image ? (
        <img
          alt=""
          className="pz-up-ad-cover"
          onError={() => setImageFailed(true)}
          referrerPolicy="no-referrer"
          src={image}
        />
      ) : null}
      <HStack className="pz-up-ad-badge-row" justify="space-between" gap="2">
        <Badge className="pz-up-ad-badge" size="sm">
          {ad.badge || "广告"}
        </Badge>
        <ExternalArrowIcon />
      </HStack>
      {image ? null : (
        <Box minW="0">
          <Text className="pz-up-ad-title">{ad.title}</Text>
          {ad.description ? <Text className="pz-up-ad-desc">{ad.description}</Text> : null}
        </Box>
      )}
    </Box>
  );
}

function RecommendGroup({
  group,
  order,
  onOpen,
}: {
  group: UpRecommendGroup;
  order: number;
  onOpen: (url: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(0);
  const pausedRef = useRef(false);
  const [scrollable, setScrollable] = useState(false);

  function cardStep() {
    const track = trackRef.current;
    if (!track || track.children.length < 2) {
      return 0;
    }
    const first = track.children[0] as HTMLElement;
    const second = track.children[1] as HTMLElement;
    return second.offsetLeft - first.offsetLeft;
  }

  function canScroll() {
    const track = trackRef.current;
    return Boolean(track && track.scrollWidth > track.clientWidth + 4);
  }

  function go(target: number) {
    const track = trackRef.current;
    const step = cardStep();
    if (!track || step <= 0 || !canScroll()) {
      return;
    }
    const count = group.items.length;
    indexRef.current = ((target % count) + count) % count;
    track.scrollTo({ left: indexRef.current * step, behavior: "smooth" });
  }

  useEffect(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const update = () => setScrollable(canScroll());
    update();
    const frame = window.requestAnimationFrame(update);
    const onScroll = () => {
      const step = cardStep();
      if (step > 0) {
        indexRef.current = Math.round(track.scrollLeft / step);
      }
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);

    // 每组错开启动，避免多个轮播同时切换；内容不足一屏时 tick 会自行跳过。
    let interval = 0;
    const kickoff = window.setTimeout(() => {
      interval = window.setInterval(() => {
        if (pausedRef.current || document.hidden || !canScroll()) {
          return;
        }
        go(indexRef.current + 1);
      }, 5000);
    }, order * 800);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(kickoff);
      if (interval) {
        window.clearInterval(interval);
      }
      track.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
    };
  }, [group.items.length, order]);

  return (
    <Box className="pz-up-group">
      <HStack align="center" gap="2" justify="space-between" mb="2" wrap="wrap">
        <Box minW="0">
          <Text className="pz-up-section-title">{group.title}</Text>
          {group.description ? (
            <Text color="gray.500" fontSize="xs" mt="0.5">
              {group.description}
            </Text>
          ) : null}
        </Box>
        <HStack align="center" gap="2">
          <Badge colorPalette="gray" size="sm" variant="subtle">
            {group.items.length} 条
          </Badge>
          {scrollable ? (
            <HStack gap="1">
              <Button
                aria-label="上一项"
                onClick={() => go(indexRef.current - 1)}
                size="xs"
                variant="outline"
              >
                ‹
              </Button>
              <Button
                aria-label="下一项"
                onClick={() => go(indexRef.current + 1)}
                size="xs"
                variant="outline"
              >
                ›
              </Button>
            </HStack>
          ) : null}
        </HStack>
      </HStack>
      <Box
        className="pz-up-carousel-track"
        onBlurCapture={() => {
          pausedRef.current = false;
        }}
        onFocusCapture={() => {
          pausedRef.current = true;
        }}
        onPointerEnter={() => {
          pausedRef.current = true;
        }}
        onPointerLeave={() => {
          pausedRef.current = false;
        }}
        ref={trackRef}
      >
        {group.items.map((item, index) => (
          <RecommendCard
            item={item}
            key={item.id || `${group.id}-${index}`}
            onOpen={() => onOpen(item.url)}
          />
        ))}
      </Box>
    </Box>
  );
}

function RecommendCard({ item, onOpen }: { item: UpRecommendItem; onOpen: () => void }) {
  const meta = kindMeta(item.kind);
  const cover = item.cover;
  return (
    <Box
      aria-label={`${meta.label}：${item.title}`}
      as="button"
      className="pz-up-card"
      data-kind={KIND_META[item.kind] ? item.kind : "web"}
      onClick={onOpen}
      title={item.description || item.title}
    >
      {cover ? (
        <img
          alt=""
          className="pz-up-card-cover"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
          referrerPolicy="no-referrer"
          src={cover}
        />
      ) : null}
      <Box className="pz-up-card-inner">
        <HStack align="center" gap="2" justify="space-between">
          <Badge className="pz-up-card-kind" size="sm">
            {meta.label}
          </Badge>
          {item.badge ? (
            <Badge className="pz-up-card-badge" size="sm">
              {item.badge}
            </Badge>
          ) : null}
        </HStack>
        <Box minW="0">
          <HStack className="pz-up-card-title" gap="0" width="100%">
            <ScrollingLabel auto text={item.title} />
          </HStack>
          {item.description ? <Text className="pz-up-card-desc">{item.description}</Text> : null}
          <HStack align="center" gap="1.5" mt="0.5" minW="0">
            {item.tags.slice(0, 3).map((tag) => (
              <Text className="pz-up-card-tag" key={tag}>
                {tag}
              </Text>
            ))}
            {item.author ? <Text className="pz-up-card-author">{item.author}</Text> : null}
            <Box flex="1" />
            <ExternalArrowIcon />
          </HStack>
        </Box>
      </Box>
    </Box>
  );
}
