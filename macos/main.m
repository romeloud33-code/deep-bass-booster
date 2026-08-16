#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <AVFoundation/AVFoundation.h>

@interface AppDelegate : NSObject <NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate>
@property (strong, nonatomic) NSWindow *window;
@property (strong, nonatomic) WKWebView *webView;
@end

@implementation AppDelegate

- (void)applicationDidFinishLaunching:(NSNotification *)aNotification {
    // 1. Configure Window Frame & Style
    NSRect screenRect = [[NSScreen mainScreen] visibleFrame];
    CGFloat width = MIN(1360, screenRect.size.width - 60);
    CGFloat height = MIN(940, screenRect.size.height - 60);
    CGFloat x = screenRect.origin.x + (screenRect.size.width - width) / 2;
    CGFloat y = screenRect.origin.y + (screenRect.size.height - height) / 2;
    NSRect windowRect = NSMakeRect(x, y, width, height);

    NSUInteger windowStyle = NSWindowStyleMaskTitled | 
                             NSWindowStyleMaskClosable | 
                             NSWindowStyleMaskMiniaturizable | 
                             NSWindowStyleMaskResizable |
                             NSWindowStyleMaskFullSizeContentView;

    self.window = [[NSWindow alloc] initWithContentRect:windowRect
                                              styleMask:windowStyle
                                                backing:NSBackingStoreBuffered
                                                  defer:NO];
    [self.window setTitle:@"DeepBass Studio - Sub-Bass Audio Booster"];
    [self.window setTitlebarAppearsTransparent:YES];
    [self.window setTitleVisibility:NSWindowTitleHidden];
    [self.window setMinSize:NSMakeSize(880, 640)];
    [self.window setBackgroundColor:[NSColor colorWithCalibratedRed:0.035 green:0.047 blue:0.075 alpha:1.0]];

    // 2. Configure WKWebView with Bridge & Permissions
    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    WKUserContentController *userContent = [[WKUserContentController alloc] init];
    [userContent addScriptMessageHandler:self name:@"nativeBridge"];
    config.userContentController = userContent;

    [config.preferences setValue:@YES forKey:@"developerExtrasEnabled"];
    config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;

    self.webView = [[WKWebView alloc] initWithFrame:self.window.contentView.bounds configuration:config];
    self.webView.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    self.webView.UIDelegate = self;
    self.webView.navigationDelegate = self;
    [self.webView setValue:@NO forKey:@"drawsBackground"];

    [self.window.contentView addSubview:self.webView];

    // 3. Load HTML App from Bundle or Local Path
    NSString *resourcePath = [[NSBundle mainBundle] resourcePath];
    NSString *htmlPath = [resourcePath stringByAppendingPathComponent:@"web/index.html"];

    if (![[NSFileManager defaultManager] fileExistsAtPath:htmlPath]) {
        NSString *currentDir = [[NSFileManager defaultManager] currentDirectoryPath];
        htmlPath = [currentDir stringByAppendingPathComponent:@"../web/index.html"];
        if (![[NSFileManager defaultManager] fileExistsAtPath:htmlPath]) {
            htmlPath = [currentDir stringByAppendingPathComponent:@"web/index.html"];
        }
    }

    NSURL *url = [NSURL fileURLWithPath:htmlPath];
    NSURL *readAccessUrl = [url URLByDeletingLastPathComponent];
    NSURL *parentAccessUrl = [readAccessUrl URLByDeletingLastPathComponent];
    [self.webView loadFileURL:url allowingReadAccessToURL:parentAccessUrl];

    // 4. Construct macOS Menu Bar
    [self setupMenuBar];

    // 5. Activate App & Present Window
    [NSApp activateIgnoringOtherApps:YES];
    [self.window makeKeyAndOrderFront:nil];
}

- (void)setupMenuBar {
    NSMenu *mainMenu = [[NSMenu alloc] init];

    // App Menu
    NSMenuItem *appMenuItem = [[NSMenuItem alloc] init];
    NSMenu *appMenu = [[NSMenu alloc] initWithTitle:@"DeepBass Studio"];
    [appMenu addItemWithTitle:@"About DeepBass Studio" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Hide DeepBass Studio" action:@selector(hide:) keyEquivalent:@"h"];
    [appMenu addItemWithTitle:@"Hide Others" action:@selector(hideOtherApplications:) keyEquivalent:@"h"];
    [appMenu addItemWithTitle:@"Show All" action:@selector(unhideAllApplications:) keyEquivalent:@""];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Quit DeepBass Studio" action:@selector(terminate:) keyEquivalent:@"q"];
    [appMenuItem setSubmenu:appMenu];
    [mainMenu addItem:appMenuItem];

    // File Menu
    NSMenuItem *fileMenuItem = [[NSMenuItem alloc] init];
    NSMenu *fileMenu = [[NSMenu alloc] initWithTitle:@"File"];
    [fileMenu addItemWithTitle:@"Open Audio File..." action:@selector(openAudioFileDialog) keyEquivalent:@"o"];
    [fileMenu addItemWithTitle:@"Render & Export Master WAV..." action:@selector(triggerExportWav) keyEquivalent:@"e"];
    [fileMenu addItem:[NSMenuItem separatorItem]];
    [fileMenu addItemWithTitle:@"Close Window" action:@selector(performClose:) keyEquivalent:@"w"];
    [fileMenuItem setSubmenu:fileMenu];
    [mainMenu addItem:fileMenuItem];

    // Control Menu
    NSMenuItem *controlMenuItem = [[NSMenuItem alloc] init];
    NSMenu *controlMenu = [[NSMenu alloc] initWithTitle:@"Playback"];
    [controlMenu addItemWithTitle:@"Play / Pause" action:@selector(triggerPlayPause) keyEquivalent:@" "];
    [controlMenu addItemWithTitle:@"Toggle A/B Bypass" action:@selector(triggerBypass) keyEquivalent:@"b"];
    [controlMenuItem setSubmenu:controlMenu];
    [mainMenu addItem:controlMenuItem];

    // Window Menu
    NSMenuItem *windowMenuItem = [[NSMenuItem alloc] init];
    NSMenu *windowMenu = [[NSMenu alloc] initWithTitle:@"Window"];
    [windowMenu addItemWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [windowMenu addItemWithTitle:@"Zoom" action:@selector(performZoom:) keyEquivalent:@""];
    [windowMenu addItem:[NSMenuItem separatorItem]];
    [windowMenu addItemWithTitle:@"Bring All to Front" action:@selector(arrangeInFront:) keyEquivalent:@""];
    [windowMenuItem setSubmenu:windowMenu];
    [mainMenu addItem:windowMenuItem];

    [NSApp setMainMenu:mainMenu];
}

- (void)openAudioFileDialog {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseFiles = YES;
    panel.canChooseDirectories = NO;
    panel.allowsMultipleSelection = NO;
    
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    panel.allowedFileTypes = @[@"wav", @"mp3", @"m4a", @"aac", @"flac", @"aiff", @"ogg"];
#pragma clang diagnostic pop

    [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
        if (result == NSModalResponseOK) {
            NSURL *url = [[panel URLs] firstObject];
            if (url) {
                NSData *data = [NSData dataWithContentsOfURL:url];
                if (data) {
                    NSString *base64 = [data base64EncodedStringWithOptions:0];
                    NSString *filename = [url lastPathComponent];
                    NSString *js = [NSString stringWithFormat:
                        @"if (window.loadAudioFromBase64) {"
                        @"  window.loadAudioFromBase64('%@', '%@');"
                        @"} else {"
                        @"  fetch('data:audio/wav;base64,%@')"
                        @"  .then(r => r.arrayBuffer())"
                        @"  .then(buf => window.audioCtx.decodeAudioData(buf))"
                        @"  .then(decoded => window.dsp.setBuffer(decoded));"
                        @"}", filename, base64, base64];
                    [self.webView evaluateJavaScript:js completionHandler:nil];
                }
            }
        }
    }];
}

- (void)saveAudioFileWithBase64:(NSString *)base64 defaultName:(NSString *)defaultName {
    NSSavePanel *savePanel = [NSSavePanel savePanel];
    savePanel.canCreateDirectories = YES;
    savePanel.nameFieldStringValue = defaultName ?: @"deepbass_master.wav";
    
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    savePanel.allowedFileTypes = @[@"wav"];
#pragma clang diagnostic pop

    [savePanel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
        if (result == NSModalResponseOK) {
            NSURL *url = [savePanel URL];
            if (url) {
                NSData *audioData = [[NSData alloc] initWithBase64EncodedString:base64 options:NSDataBase64DecodingIgnoreUnknownCharacters];
                NSError *writeErr = nil;
                [audioData writeToURL:url options:NSDataWritingAtomic error:&writeErr];
                
                if (writeErr) {
                    NSAlert *alert = [[NSAlert alloc] init];
                    alert.messageText = @"Save Failed";
                    alert.informativeText = [writeErr localizedDescription];
                    [alert runModal];
                } else {
                    // Notify JS of successful save
                    NSString *js = [NSString stringWithFormat:@"if (window.onNativeSaveSuccess) { window.onNativeSaveSuccess('%@'); }", [url path]];
                    [self.webView evaluateJavaScript:js completionHandler:nil];
                }
            }
        }
    }];
}

- (void)triggerExportWav {
    [self.webView evaluateJavaScript:@"document.getElementById('btn-render-action')?.click();" completionHandler:nil];
}

- (void)triggerPlayPause {
    [self.webView evaluateJavaScript:@"document.getElementById('btn-play-pause')?.click();" completionHandler:nil];
}

- (void)triggerBypass {
    [self.webView evaluateJavaScript:@"document.getElementById('btn-ab-bypass')?.click();" completionHandler:nil];
}

// WKScriptMessageHandler for Native macOS Bridge
- (void)userContentController:(WKUserContentController *)userContentController didReceiveScriptMessage:(WKScriptMessage *)message {
    if ([message.name isEqualToString:@"nativeBridge"]) {
        NSDictionary *dict = (NSDictionary *)message.body;
        if (![dict isKindOfClass:[NSDictionary class]]) return;

        NSString *action = dict[@"action"];
        if ([action isEqualToString:@"openFileDialog"]) {
            [self openAudioFileDialog];
        } else if ([action isEqualToString:@"saveFileDialog"]) {
            NSString *base64 = dict[@"base64"];
            NSString *filename = dict[@"filename"];
            if (base64) {
                [self saveAudioFileWithBase64:base64 defaultName:filename];
            }
        }
    }
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender {
    return YES;
}

@end

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        AppDelegate *delegate = [[AppDelegate alloc] init];
        [app setDelegate:delegate];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app run];
    }
    return 0;
}
