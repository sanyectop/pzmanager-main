/** 启动页账户面板：头像与用户名可点击更换 / 恢复默认（改动立即落盘）。 */
import { Avatar, Box, Button, HStack, Input, Menu, Portal, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";

/**
 * 账户面板。
 *
 * - 头像：点击弹出菜单，「更换头像…」走图片选择、「恢复默认头像」清掉自定义头像。
 * - 用户名：点击弹出菜单，「修改用户名…」开小弹窗、「恢复默认用户名」清掉覆盖名。
 * - 所有改动都由父组件立即调用后端保存，这里不维护"未保存草稿"。
 */
export function LaunchAccountPanel({
  accountName,
  displayName,
  avatarUrl,
  hasCustomName,
  hasCustomAvatar,
  accountHidden,
  saving,
  isSteamProfile,
  onToggleAccountHidden,
  onChangeAvatar,
  onResetAvatar,
  onChangeName,
  onResetName,
}: {
  /** Steam 账户名（可隐藏）；本地账户 / 未检测到 Steam 时为 null。 */
  accountName: string | null;
  /** 当前显示名：自定义名 → Steam Persona 名 →「玩家」。 */
  displayName: string;
  /** 自定义头像的 object URL；null = 用首字母头像。 */
  avatarUrl: string | null;
  hasCustomName: boolean;
  hasCustomAvatar: boolean;
  accountHidden: boolean;
  saving: boolean;
  isSteamProfile: boolean;
  onToggleAccountHidden: () => void;
  onChangeAvatar: () => void;
  onResetAvatar: () => void;
  /** 返回 true = 已保存，关闭弹窗。 */
  onChangeName: (name: string) => Promise<boolean>;
  onResetName: () => Promise<boolean>;
}) {
  const [nameDialogOpen, setNameDialogOpen] = useState(false);

  useEffect(() => {
    if (!nameDialogOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNameDialogOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nameDialogOpen]);

  return (
    <>
      <HStack align="center" gap="3" minW="0">
        <Menu.Root positioning={{ placement: "top-start" }}>
          <Menu.Trigger asChild>
            <Button
              aria-label="更换账户头像"
              className="pz-account-avatar-button"
              disabled={saving}
              title="更换头像"
              variant="plain"
            >
              <Avatar.Root colorPalette="blue" size="md">
                {avatarUrl ? <Avatar.Image alt={displayName} src={avatarUrl} /> : null}
                <Avatar.Fallback name={displayName} />
              </Avatar.Root>
            </Button>
          </Menu.Trigger>
          <Menu.Positioner className="pz-menu-positioner">
            <Menu.Content className="pz-workshop-tag-menu-content" minW="180px">
              <Menu.Item value="change-avatar" onSelect={onChangeAvatar}>
                更换头像…
              </Menu.Item>
              <Menu.Item
                disabled={!hasCustomAvatar || saving}
                value="reset-avatar"
                onSelect={onResetAvatar}
              >
                恢复默认头像
              </Menu.Item>
            </Menu.Content>
          </Menu.Positioner>
        </Menu.Root>
        <Box minW="0">
          <Text color="gray.500" fontSize="xs" fontWeight="700" letterSpacing="0.08em">
            {isSteamProfile ? "STEAM ACCOUNT" : "本地账户"}
          </Text>
          <Menu.Root positioning={{ placement: "top-start" }}>
            <Menu.Trigger asChild>
              <Button
                aria-label="修改用户名"
                className="pz-account-name-button"
                disabled={saving}
                title="修改用户名"
                variant="plain"
              >
                {displayName}
              </Button>
            </Menu.Trigger>
            <Menu.Positioner className="pz-menu-positioner">
              <Menu.Content className="pz-workshop-tag-menu-content" minW="180px">
                <Menu.Item
                  disabled={saving}
                  value="change-name"
                  onSelect={() => setNameDialogOpen(true)}
                >
                  修改用户名…
                </Menu.Item>
                <Menu.Item
                  disabled={!hasCustomName || saving}
                  value="reset-name"
                  onSelect={() => void onResetName()}
                >
                  恢复默认用户名
                </Menu.Item>
              </Menu.Content>
            </Menu.Positioner>
          </Menu.Root>
          {accountName !== null && (
            <Box
              aria-label={accountHidden ? "显示 Steam 账号" : "隐藏 Steam 账号"}
              as="button"
              className={`pz-steam-id-toggle${accountHidden ? " is-hidden" : ""}`}
              onClick={onToggleAccountHidden}
            >
              <Text className="pz-steam-id-value" color="gray.500" fontSize="xs" overflowWrap="anywhere">
                {accountName}
              </Text>
              <Box aria-hidden="true" className="pz-steam-id-line" />
            </Box>
          )}
        </Box>
      </HStack>
      <AccountNameDialog
        busy={saving}
        currentName={displayName}
        onCancel={() => setNameDialogOpen(false)}
        onConfirm={async (name) => {
          if (await onChangeName(name)) {
            setNameDialogOpen(false);
          }
        }}
        open={nameDialogOpen}
      />
    </>
  );
}

/** 修改用户名的小弹窗：留空 = 恢复默认（Steam Persona 名 /「玩家」）。 */
function AccountNameDialog({
  open,
  busy,
  currentName,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  currentName: string;
  onCancel: () => void;
  onConfirm: (name: string) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(currentName);
    }
  }, [open, currentName]);

  if (!open) {
    return null;
  }

  const trimmed = draft.trim();
  return (
    <Portal>
      <Box className="pz-resource-file-overlay" onClick={onCancel}>
        <Box
          aria-label="修改用户名"
          aria-modal="true"
          className="pz-resource-file-dialog pz-version-drive-dialog"
          onClick={(event) => event.stopPropagation()}
          role="dialog"
        >
          <HStack align="flex-start" gap="3" justify="space-between">
            <Text color="gray.900" fontSize="lg" fontWeight="700">
              修改用户名
            </Text>
            <Button aria-label="关闭修改用户名" onClick={onCancel} size="sm" variant="ghost">
              ×
            </Button>
          </HStack>
          <Text color="gray.600" fontSize="sm" mt="3">
            只影响启动器里显示的名字，不会修改 Steam 账号。留空并保存即可恢复默认。
          </Text>
          <Input
            aria-label="用户名"
            autoFocus
            disabled={busy}
            maxLength={32}
            mt="3"
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !busy) {
                void onConfirm(trimmed);
              }
            }}
            placeholder="输入要显示的用户名"
            size="sm"
            value={draft}
          />
          <HStack justify="flex-end" gap="2" mt="4" wrap="wrap">
            <Button onClick={onCancel} size="sm" variant="ghost">
              取消
            </Button>
            <Button
              colorPalette="blue"
              disabled={busy}
              onClick={() => void onConfirm(trimmed)}
              size="sm"
            >
              保存
            </Button>
          </HStack>
        </Box>
      </Box>
    </Portal>
  );
}
