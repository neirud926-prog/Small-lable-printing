//! Silent label printing through a hidden WebView2 window, as Tiny 2D Code Print does
//! (docs/adr/0002-silent-printing-through-webview2.md). No console window opens and the
//! Windows default printer is never changed.

#[cfg(not(windows))]
pub async fn print_html(
    _app: tauri::AppHandle,
    _html: String,
    _printer_name: String,
    _width_mm: f64,
    _height_mm: f64,
) -> Result<(), String> {
    Err("Printing needs Windows.".into())
}

/// Loads `html` into a hidden window and prints it on `printer_name` (the Windows default
/// printer when empty) on a `width_mm` × `height_mm` page with no margins, then closes the window.
///
/// The page is not loaded through Tauri: Tauri rewrites a `data:` page to add the app's CSP and
/// then drops the page-load event, so the print would wait forever (Tiny 2D Code Print v0.2.0).
#[cfg(windows)]
pub async fn print_html(
    app: tauri::AppHandle,
    html: String,
    printer_name: String,
    width_mm: f64,
    height_mm: f64,
) -> Result<(), String> {
    use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
    use std::sync::Arc;
    use std::time::Duration;
    use tauri::{async_runtime::channel, webview::PageLoadEvent, WebviewUrl, WebviewWindowBuilder};

    const BLANK_WAIT: Duration = Duration::from_secs(5);
    const LOAD_TIMEOUT: Duration = Duration::from_secs(60);
    static NEXT_WINDOW: AtomicU32 = AtomicU32::new(0);

    let page = PageInches::from_mm(width_mm, height_mm)?;
    let label = format!("label-print-{}", NEXT_WINDOW.fetch_add(1, Ordering::Relaxed));
    let (blank_tx, mut blank) = channel::<()>(1);
    let (done_tx, mut done) = channel::<Result<(), String>>(1);
    // Set once the label page has loaded and the print started: from then on there is no limit,
    // since giving up could not stop a label already sent to the printer.
    let started = Arc::new(AtomicBool::new(false));
    {
        let (blank_tx, done_tx, started) = (blank_tx.clone(), done_tx.clone(), started.clone());
        std::thread::spawn(move || {
            std::thread::sleep(BLANK_WAIT);
            let _ = blank_tx.try_send(());
            std::thread::sleep(LOAD_TIMEOUT);
            if !started.load(Ordering::SeqCst) {
                let seconds = LOAD_TIMEOUT.as_secs();
                let _ = done_tx.try_send(Err(format!(
                    "the label page did not load within {seconds} seconds"
                )));
            }
        });
    }
    let window = WebviewWindowBuilder::new(
        &app,
        label,
        WebviewUrl::External("about:blank".parse().expect("about:blank is a URL")),
    )
    .visible(false)
    .skip_taskbar(true)
    .disable_javascript()
    .on_page_load(move |_, page| {
        if page.event() == PageLoadEvent::Finished {
            let _ = blank_tx.try_send(());
        }
    })
    .build()
    .map_err(|error| format!("could not open the print window: {error}"))?;

    let result: Result<(), String> = async {
        // The blank page loads first, so the next navigation to finish is the label's.
        blank.recv().await;
        window
            .with_webview(move |webview| {
                if let Err(error) =
                    load_and_print(&webview, &html, printer_name, page, done_tx.clone(), started)
                {
                    let _ = done_tx.try_send(Err(hresult_error(error.code().0)));
                }
            })
            .map_err(|error| error.to_string())?;
        done.recv().await.ok_or("the print did not finish")?
    }
    .await;
    let _ = window.destroy();
    result
}

/// A page size in inches, the unit WebView2 print settings take.
#[derive(Clone, Copy, Debug, PartialEq)]
struct PageInches {
    width: f64,
    height: f64,
}

impl PageInches {
    #[cfg_attr(not(windows), allow(dead_code))]
    fn from_mm(width_mm: f64, height_mm: f64) -> Result<Self, String> {
        let valid = |mm: f64| mm.is_finite() && mm > 0.0;
        if !valid(width_mm) || !valid(height_mm) {
            return Err(format!("the label size {width_mm} × {height_mm} mm is not valid"));
        }
        Ok(Self {
            width: width_mm / 25.4,
            height: height_mm / 25.4,
        })
    }
}

/// Gives WebView2 the page and, when it has loaded, starts the print (`start_print`).
#[cfg(windows)]
fn load_and_print(
    webview: &tauri::webview::PlatformWebview,
    html: &str,
    printer_name: String,
    page: PageInches,
    done: tauri::async_runtime::Sender<Result<(), String>>,
    started: std::sync::Arc<std::sync::atomic::AtomicBool>,
) -> windows::core::Result<()> {
    use std::sync::atomic::Ordering;
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, NavigationCompletedEventHandler};
    use windows::core::{BOOL, HSTRING};

    unsafe {
        let core = webview.controller().CoreWebView2()?;
        let environment = webview.environment().clone();
        let printer = core.clone();
        let handler = NavigationCompletedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            if started.swap(true, Ordering::SeqCst) {
                return Ok(()); // only the label page's navigation counts
            }
            let mut loaded = BOOL::default();
            args.IsSuccess(&mut loaded)?;
            if !loaded.as_bool() {
                let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                args.WebErrorStatus(&mut status)?;
                let _ = done.try_send(Err(format!(
                    "the label page did not load (WebView2 error {})",
                    status.0
                )));
                return Ok(());
            }
            if let Err(error) = start_print(&printer, &environment, &printer_name, page, done.clone())
            {
                let _ = done.try_send(Err(hresult_error(error.code().0)));
            }
            Ok(())
        }));
        let mut token = 0i64;
        core.add_NavigationCompleted(&handler, &mut token)?;
        core.NavigateToString(&HSTRING::from(html))
    }
}

/// Starts the print; `done` gets its outcome when WebView2 has handed the job to the driver.
#[cfg(windows)]
fn start_print(
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
    environment: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment,
    printer_name: &str,
    page: PageInches,
    done: tauri::async_runtime::Sender<Result<(), String>>,
) -> windows::core::Result<()> {
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, PrintCompletedHandler};
    use windows::core::{Interface, HSTRING};

    const _: () = assert!(
        COREWEBVIEW2_PRINT_STATUS_SUCCEEDED.0 == PRINT_SUCCEEDED
            && COREWEBVIEW2_PRINT_STATUS_PRINTER_UNAVAILABLE.0 == PRINT_PRINTER_UNAVAILABLE
    );

    unsafe {
        let core: ICoreWebView2_16 = core.cast()?;
        let settings = environment
            .cast::<ICoreWebView2Environment6>()?
            .CreatePrintSettings()?;
        settings.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT)?;
        settings.SetScaleFactor(1.0)?;
        settings.SetPageWidth(page.width)?;
        settings.SetPageHeight(page.height)?;
        settings.SetMarginTop(0.0)?;
        settings.SetMarginBottom(0.0)?;
        settings.SetMarginLeft(0.0)?;
        settings.SetMarginRight(0.0)?;
        settings.SetShouldPrintBackgrounds(true)?;
        settings.SetShouldPrintHeaderAndFooter(false)?;
        let settings2: ICoreWebView2PrintSettings2 = settings.cast()?;
        if !printer_name.is_empty() {
            settings2.SetPrinterName(&HSTRING::from(printer_name))?;
        }
        settings2.SetCopies(1)?;
        // Without a custom media size WebView2 keeps the driver's paper, not PageWidth/PageHeight.
        settings2.SetMediaSize(COREWEBVIEW2_PRINT_MEDIA_SIZE_CUSTOM)?;
        let handler = PrintCompletedHandler::create(Box::new(move |result, status| {
            let _ = done.try_send(print_outcome(
                result.err().map_or(0, |error| error.code().0),
                status.0,
            ));
            Ok(())
        }));
        core.Print(&settings, &handler)
    }
}

/// `COREWEBVIEW2_PRINT_STATUS` values (checked against webview2-com at compile time on Windows).
const PRINT_SUCCEEDED: i32 = 0;
const PRINT_PRINTER_UNAVAILABLE: i32 = 1;

/// What a finished WebView2 print means, from its HRESULT and `COREWEBVIEW2_PRINT_STATUS`.
#[cfg_attr(not(windows), allow(dead_code))]
fn print_outcome(hresult: i32, status: i32) -> Result<(), String> {
    if hresult < 0 {
        return Err(hresult_error(hresult));
    }
    match status {
        PRINT_SUCCEEDED => Ok(()),
        PRINT_PRINTER_UNAVAILABLE => Err("the printer is not available".into()),
        _ => Err(format!(
            "the printer driver reported an error (print status {status})"
        )),
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
fn hresult_error(hresult: i32) -> String {
    format!("the print failed (HRESULT 0x{:08X})", hresult as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn page_size_is_in_inches() {
        let page = PageInches::from_mm(25.4, 50.8).unwrap();
        assert_eq!(page, PageInches { width: 1.0, height: 2.0 });
        assert!((PageInches::from_mm(34.4, 25.0).unwrap().width - 1.354_330_7).abs() < 1e-6);
    }

    #[test]
    fn a_missing_or_zero_label_size_is_refused() {
        assert!(PageInches::from_mm(0.0, 25.0).is_err());
        assert!(PageInches::from_mm(34.4, f64::NAN).is_err());
        assert!(PageInches::from_mm(-1.0, 25.0).is_err());
    }

    #[test]
    fn print_status_becomes_the_driver_result() {
        assert_eq!(print_outcome(0, 0), Ok(()));
        assert_eq!(print_outcome(0, 1), Err("the printer is not available".into()));
        assert_eq!(
            print_outcome(0, 2),
            Err("the printer driver reported an error (print status 2)".into())
        );
        assert_eq!(
            print_outcome(0x8000_4004_u32 as i32, 0),
            Err("the print failed (HRESULT 0x80004004)".into())
        );
    }
}
