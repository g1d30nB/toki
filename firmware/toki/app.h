// Where Claude is working (14 Dec): the Claude desktop app (everything Buddy
// carries), a terminal, or an editor (VS Code, other IDEs), from the bridge's
// hooks. Shown as a small icon top right; App in simulator/src/replay/events.ts.
#pragma once

#include <stdint.h>
#include <string.h>

namespace toki {

enum class App : uint8_t { Desktop, Terminal, Editor };

/** The bridge's word for it ("terminal", "editor"); anything else is the desktop. */
inline App appFrom(const char* s) {
  if (s && !strcmp(s, "terminal")) return App::Terminal;
  if (s && !strcmp(s, "editor")) return App::Editor;
  return App::Desktop;
}

}  // namespace toki
