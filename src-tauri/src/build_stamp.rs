//! 窗口左下角 build 编号水印（编译期配置，见 build-stamp.toml / build.rs）。
//!
//! 实现：一个顶层 Owned 弹窗（`WS_POPUP` + `WS_EX_LAYERED | WS_EX_TRANSPARENT`，
//! owner = 主窗口），GDI 把文本画进带 alpha 的 32bpp DIB（白字黑底，R 通道亮度即
//! 抗锯齿覆盖率），再逐像素还原成预乘的水印色，用 UpdateLayeredWindow 贴上去。
//!
//! 为什么不用 WS_CHILD 子窗口：UpdateLayeredWindow 不支持子窗口（实测创建即
//! 0x80070057）。Owned 弹窗天生浮在 owner 之上、随 owner 最小化/销毁联动。
//! 点击穿透靠 WS_EX_TRANSPARENT；定位用 SetWinEventHook（EVENT_OBJECT_LOCATIONCHANGE）
//! 精确跟踪主窗口移动/缩放（拖动零延迟），另有 WM_TIMER 兜底轮询。

use std::cell::Cell;
use std::thread;

use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM};
use windows::Win32::Graphics::Gdi::{
    AC_SRC_ALPHA, AC_SRC_OVER, ANTIALIASED_QUALITY, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION,
    BLACKNESS, BI_RGB, CLIP_DEFAULT_PRECIS, ClientToScreen, CreateCompatibleDC, CreateDIBSection,
    CreateFontW, DEFAULT_CHARSET, DEFAULT_PITCH, DIB_RGB_COLORS, DeleteDC, DeleteObject,
    FF_DONTCARE, FW_NORMAL, GetDC, GetTextExtentPoint32W, HDC, HFONT, HGDIOBJ, OUT_DEFAULT_PRECIS,
    PatBlt, ReleaseDC, SelectObject, SetBkColor, SetBkMode, SetTextColor, TextOutW, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentProcessId;
use windows::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetClientRect, GetMessageW, IsWindow,
    PostQuitMessage, RegisterClassW, SetTimer, SetWindowPos, TranslateMessage, UpdateLayeredWindow,
    EVENT_OBJECT_LOCATIONCHANGE, MSG, OBJID_WINDOW, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER,
    ULW_ALPHA, WINEVENT_OUTOFCONTEXT, WM_DESTROY, WM_TIMER, WNDCLASSW, WS_EX_LAYERED,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_POPUP, WS_VISIBLE,
};

/// 左边距（**逻辑**像素，实际值按 DPI 换算）。
const MARGIN_LEFT: i32 = 4;
/// 底边距（**逻辑**像素，实际值按 DPI 换算）。
const MARGIN_BOTTOM: i32 = 4;
/// 字号：负值 = 字符 em 高度（**逻辑**像素，实际值按 DPI 换算）。
const FONT_HEIGHT: i32 = -12;
/// 文字颜色（#FAFA3A 柠檬黄）。
const STAMP_R: u8 = 0xFA;
const STAMP_G: u8 = 0xFA;
const STAMP_B: u8 = 0x3A;
/// 整体不透明度（SourceConstantAlpha）：255 = 不透明。
const STAMP_ALPHA: u8 = 255;

// option_env! 的组合方法在 const 里不可用（is_some_and/str 比较均未 const 稳定），
// 改为运行时读取——init 只调用一次，等价于编译期常量。
fn stamp_enabled() -> bool {
    matches!(option_env!("PZM_BUILD_STAMP_ENABLED"), Some("true"))
}

fn stamp_text() -> &'static str {
    option_env!("PZM_BUILD_STAMP_TEXT").unwrap_or("")
}

thread_local! {
    static PARENT: Cell<HWND> = Cell::new(HWND(std::ptr::null_mut()));
    /// 本线程创建的水印窗口。
    static STAMP_WINDOW: Cell<HWND> = Cell::new(HWND(std::ptr::null_mut()));
    /// 水印窗口尺寸 = 文本尺寸（UpdateLayeredWindow 设置）。
    static STAMP_SIZE: Cell<(i32, i32)> = Cell::new((0, 0));
    /// 上次摆放的屏幕坐标，变化才 SetWindowPos。
    static LAST_POS: Cell<(i32, i32)> = Cell::new((i32::MIN, i32::MIN));
    /// 水印文本与绘制时的 DPI 倍率：DPI 变化（拖到另一块屏幕）时按新倍率重绘。
    static STAMP_TEXT: Cell<&'static str> = Cell::new("");
    static STAMP_SCALE: Cell<f32> = Cell::new(1.0);
}

/// 主窗口当前 DPI 倍率（96dpi = 1.0）。启动器窗口是逻辑尺寸、系统按 125%/150% 放大，
/// 字号和边距都必须跟着放大，否则高 DPI 下水印只有一半大小、糊成一团。
fn dpi_scale(hwnd: HWND) -> f32 {
    let dpi = unsafe { GetDpiForWindow(hwnd) };
    if dpi == 0 {
        return 1.0;
    }
    dpi as f32 / 96.0
}

/// 逻辑像素 → 物理像素。
fn scaled(value: i32, scale: f32) -> i32 {
    ((value as f32) * scale).round() as i32
}

/// 在 Tauri setup 里调用一次；开关关闭或文本为空时零开销直接返回。
pub fn init(window: &tauri::WebviewWindow) {
    let text = stamp_text();
    if !stamp_enabled() || text.trim().is_empty() {
        return;
    }
    // tauri 依赖的 windows crate 小版本可能与本 crate 不同，HWND 类型不互通，
    // 只取裸指针重建本 crate 的 HWND（同一布局）。
    let Ok(raw) = window.hwnd() else {
        crate::launcher_log::error("build 编号水印：拿不到主窗口句柄，跳过绘制。");
        return;
    };
    // 跨线程传 usize（Send）；HWND 在工作线程里重建。直接传 windows crate 的
    // HWND/裸指针会被 2021 版闭包逐字段捕获而绕过 Send 包装。
    let parent = raw.0 as usize;
    if let Err(error) = thread::Builder::new()
        .name("build-stamp".into())
        .spawn(move || unsafe { run(HWND(parent as *mut core::ffi::c_void), text) })
    {
        crate::launcher_log::error(&format!("build 编号水印：工作线程启动失败：{error}"));
    }
}

/// 工作线程主体：注册类 → 创建 Owned 弹窗 → 画文本 → 装位置钩子 → 消息循环。
unsafe fn run(parent: HWND, text: &'static str) {
    let hinstance = match GetModuleHandleW(PCWSTR::null()) {
        Ok(module) => module,
        Err(error) => {
            crate::launcher_log::error(&format!("build 编号水印：GetModuleHandleW 失败：{error}"));
            return;
        }
    };
    PARENT.with(|cell| cell.set(parent));

    let class_name = w!("pzm-build-stamp");
    let class = WNDCLASSW {
        style: Default::default(),
        lpfnWndProc: Some(stamp_wndproc),
        cbClsExtra: 0,
        cbWndExtra: 0,
        hInstance: hinstance.into(),
        hIcon: Default::default(),
        hCursor: Default::default(),
        hbrBackground: Default::default(),
        lpszMenuName: PCWSTR::null(),
        lpszClassName: class_name,
    };
    RegisterClassW(&class);

    // 顶层 Owned 弹窗：WS_POPUP + hwndParent 当 owner 用，永远浮在 owner 之上，
    // 随 owner 最小化/销毁联动。WS_EX_TRANSPARENT 让鼠标事件整体穿透；
    // 必须带 WS_VISIBLE——UpdateLayeredWindow 只更新内容，不会替你显示窗口。
    let stamp_window = match CreateWindowExW(
        WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW,
        class_name,
        PCWSTR::null(),
        WS_POPUP | WS_VISIBLE,
        -32000,
        0,
        1,
        1,
        Some(parent),
        None,
        Some(hinstance.into()),
        None,
    ) {
        Ok(hwnd) => hwnd,
        Err(error) => {
            crate::launcher_log::error(&format!("build 编号水印：创建水印窗口失败：{error}"));
            return;
        }
    };
    STAMP_WINDOW.with(|cell| cell.set(stamp_window));
    STAMP_TEXT.with(|cell| cell.set(text));

    let scale = dpi_scale(parent);
    STAMP_SCALE.with(|cell| cell.set(scale));
    match draw_stamp_text(stamp_window, text, scale) {
        Ok((width, height)) => STAMP_SIZE.with(|cell| cell.set((width, height))),
        Err(error) => {
            crate::launcher_log::error(&format!("build 编号水印：绘制失败：{error}"));
            return;
        }
    }
    reposition_stamp();

    // 位置/尺寸变化的实时跟踪：WinEvent 钩子限定本进程，回调在本线程经消息循环
    // 投递（WINEVENT_OUTOFCONTEXT），拖动/缩放零延迟贴合左下角。
    SetWinEventHook(
        EVENT_OBJECT_LOCATIONCHANGE,
        EVENT_OBJECT_LOCATIONCHANGE,
        None,
        Some(stamp_winevent),
        GetCurrentProcessId(),
        0,
        WINEVENT_OUTOFCONTEXT,
    );

    // 兜底轮询：钩子漏掉的场景（如恢复最小化）也每 500ms 校正一次位置。
    SetTimer(Some(stamp_window), 1, 500, None);

    // 主窗口销毁 → Owned 弹窗随之销毁 → WM_DESTROY → 线程结束。
    let mut msg = MSG::default();
    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
        let _ = TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}

unsafe extern "system" fn stamp_wndproc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_TIMER => {
            unsafe {
                // DPI 变了（比如把窗口拖到另一块缩放不同的屏幕）→ 按新倍率重绘。
                let parent = PARENT.with(|cell| cell.get());
                if !parent.is_invalid() {
                    let scale = dpi_scale(parent);
                    let last = STAMP_SCALE.with(|cell| cell.get());
                    if (scale - last).abs() > 0.001 {
                        STAMP_SCALE.with(|cell| cell.set(scale));
                        match draw_stamp_text(hwnd, STAMP_TEXT.with(|cell| cell.get()), scale) {
                            Ok(size) => {
                                STAMP_SIZE.with(|cell| cell.set(size));
                                LAST_POS.with(|cell| cell.set((i32::MIN, i32::MIN)));
                            }
                            Err(error) => crate::launcher_log::error(&format!(
                                "build 编号水印：DPI 变化后重绘失败：{error}"
                            )),
                        }
                    }
                }
                reposition_stamp()
            };
            LRESULT(0)
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

/// WinEvent 回调：只认主窗口本体（OBJID_WINDOW）的位置/尺寸变化。
unsafe extern "system" fn stamp_winevent(
    _hook: HWINEVENTHOOK,
    _event: u32,
    hwnd: HWND,
    idobject: i32,
    idchild: i32,
    _event_thread: u32,
    _event_time: u32,
) {
    if idobject != OBJID_WINDOW.0 || idchild != 0 {
        return;
    }
    let parent = PARENT.with(|cell| cell.get());
    if parent.is_invalid() || hwnd != parent {
        return;
    }
    let stamp = STAMP_WINDOW.with(|cell| cell.get());
    if stamp.is_invalid() {
        return;
    }
    unsafe { reposition_stamp() };
}

/// 把水印摆到主窗口客户区左下角（左 4px、下 4px）；位置没变就不动窗口。
unsafe fn reposition_stamp() {
    let parent = PARENT.with(|cell| cell.get());
    if parent.is_invalid() || !IsWindow(Some(parent)).as_bool() {
        return;
    }
    let mut rect = RECT::default();
    if GetClientRect(parent, &mut rect).is_err() {
        return;
    }
    let mut origin = POINT { x: 0, y: 0 };
    if !ClientToScreen(parent, &mut origin).as_bool() {
        return;
    }
    let scale = STAMP_SCALE.with(|cell| cell.get());
    let (_, height) = STAMP_SIZE.with(|cell| cell.get());
    let x = origin.x + scaled(MARGIN_LEFT, scale);
    let y = origin.y + (rect.bottom - rect.top) - height - scaled(MARGIN_BOTTOM, scale);
    let last = LAST_POS.with(|cell| cell.get());
    if (x, y) == last {
        return;
    }
    LAST_POS.with(|cell| cell.set((x, y)));
    let stamp = STAMP_WINDOW.with(|cell| cell.get());
    // 必须 SWP_NOZORDER：Owned 弹窗本来就恒定浮在 owner 之上，不需要也不应该动 z 序。
    // 之前用 HWND_TOP 会把水印抬到**所有**非置顶窗口之上——启动器被别的程序盖住时，
    // 水印会孤零零地飘在别人家的界面上。
    let _ = SetWindowPos(stamp, None, x, y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOZORDER);
}

/// 把文本画成带 alpha 的层化内容贴到 `hwnd`；返回文本像素尺寸。
/// 技巧：白字画在黑底上，R 通道的值就是该像素的抗锯齿覆盖率，按它还原
/// 预乘水印色，比 GDI 直画彩色更干净（GDI 不写 alpha 通道）。
///
/// 所有 GDI 句柄都在函数末尾统一释放：中途任何一步失败也走同一段清理，
/// 不会因为 `?` 提前返回而泄漏 HDC / HBITMAP / HFONT。
unsafe fn draw_stamp_text(
    hwnd: HWND,
    text: &str,
    scale: f32,
) -> windows::core::Result<(i32, i32)> {
    let wide: Vec<u16> = text.encode_utf16().collect();
    let hdc_screen = GetDC(None);
    let mut mem: Option<HDC> = None;
    let mut font: Option<HFONT> = None;
    let mut old_font: Option<HGDIOBJ> = None;
    let mut bitmap: Option<HGDIOBJ> = None;
    let mut old_bitmap: Option<HGDIOBJ> = None;

    let outcome = (|| -> windows::core::Result<(i32, i32)> {
        let mem_dc = CreateCompatibleDC(Some(hdc_screen));
        mem = Some(mem_dc);

        let created_font = CreateFontW(
            scaled(FONT_HEIGHT, scale),
            0,
            0,
            0,
            FW_NORMAL.0 as i32,
            0,
            0,
            0,
            DEFAULT_CHARSET,
            OUT_DEFAULT_PRECIS,
            CLIP_DEFAULT_PRECIS,
            // 层化表面上用灰度抗锯齿：ClearType 的次像素采样会让 R 通道覆盖率
            // 左右不均，描出来的边反而更脏。
            ANTIALIASED_QUALITY,
            (DEFAULT_PITCH.0 | FF_DONTCARE.0) as u32,
            w!("Segoe UI"),
        );
        font = Some(created_font);
        old_font = Some(SelectObject(mem_dc, created_font.into()));

        let mut size = SIZE::default();
        GetTextExtentPoint32W(mem_dc, &wide, &mut size).ok()?;
        let (width, height) = (size.cx.max(1), size.cy.max(1));

        let mut bmi = BITMAPINFO::default();
        bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
        bmi.bmiHeader.biWidth = width;
        // 负高度 = top-down，内存行序从上到下，与 TextOut 的书写方向一致。
        bmi.bmiHeader.biHeight = -height;
        bmi.bmiHeader.biPlanes = 1;
        bmi.bmiHeader.biBitCount = 32;
        bmi.bmiHeader.biCompression = BI_RGB.0;

        let mut bits: *mut core::ffi::c_void = std::ptr::null_mut();
        let created_bitmap = CreateDIBSection(
            Some(mem_dc),
            &bmi,
            DIB_RGB_COLORS,
            &mut bits,
            None,
            0,
        )?;
        bitmap = Some(created_bitmap.into());
        old_bitmap = Some(SelectObject(mem_dc, created_bitmap.into()));

        PatBlt(mem_dc, 0, 0, width, height, BLACKNESS).ok()?;
        SetBkColor(mem_dc, COLORREF(0));
        SetBkMode(mem_dc, TRANSPARENT);
        SetTextColor(mem_dc, COLORREF(0x00FF_FFFF));
        TextOutW(mem_dc, 0, 0, &wide).ok()?;

        // 内存布局 BGRA：R 字节 = 覆盖率，按它预乘水印色。
        let pixels =
            std::slice::from_raw_parts_mut(bits.cast::<u8>(), (width * height * 4) as usize);
        for pixel in pixels.chunks_exact_mut(4) {
            let coverage = pixel[2] as u32;
            pixel[0] = ((STAMP_B as u32) * coverage / 255) as u8;
            pixel[1] = ((STAMP_G as u32) * coverage / 255) as u8;
            pixel[2] = ((STAMP_R as u32) * coverage / 255) as u8;
            pixel[3] = coverage as u8;
        }

        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: STAMP_ALPHA,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        UpdateLayeredWindow(
            hwnd,
            Some(hdc_screen),
            None,
            Some(&SIZE { cx: width, cy: height }),
            Some(mem_dc),
            Some(&POINT { x: 0, y: 0 }),
            COLORREF(0),
            Some(&blend),
            ULW_ALPHA,
        )?;
        Ok((width, height))
    })();

    // 统一清理：先把原对象选回 DC，再删自己创建的。
    if let Some(mem_dc) = mem {
        if let Some(previous) = old_bitmap {
            SelectObject(mem_dc, previous);
        }
        if let Some(previous) = old_font {
            SelectObject(mem_dc, previous);
        }
        let _ = DeleteDC(mem_dc);
    }
    if let Some(created) = bitmap {
        let _ = DeleteObject(created);
    }
    if let Some(created) = font {
        let _ = DeleteObject(created.into());
    }
    ReleaseDC(None, hdc_screen);
    outcome
}
