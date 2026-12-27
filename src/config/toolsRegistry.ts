export interface ToolRegistryItem {
  id: string;
  nameKey: string;
  defaultName: string;
  defaultSize: { width: number, height: number };
  minSize: { width: number, height: number };
  isUtility?: boolean;
}

export const TOOLS_REGISTRY: ToolRegistryItem[] = [
  { id: 'stopwatch', nameKey: 'stopwatch', defaultName: 'Stopwatch', defaultSize: { width: 380, height: 460 }, minSize: { width: 340, height: 400 } },
  { id: 'minitimer', nameKey: 'minitimer', defaultName: 'Mini Timer', defaultSize: { width: 420, height: 580 }, minSize: { width: 340, height: 520 } },
  { id: 'reminders', nameKey: 'reminders', defaultName: 'Reminders', defaultSize: { width: 440, height: 620 }, minSize: { width: 400, height: 580 } },
  { id: 'calc', nameKey: 'calc', defaultName: 'Calculator', defaultSize: { width: 420, height: 500 }, minSize: { width: 380, height: 480 } },
  { id: 'tasks', nameKey: 'tasks', defaultName: 'Tasks', defaultSize: { width: 480, height: 580 }, minSize: { width: 470, height: 560 } },
  { id: 'notes', nameKey: 'notes', defaultName: 'Notes', defaultSize: { width: 460, height: 580 }, minSize: { width: 380, height: 400 } },

  { id: 'periodicTable', nameKey: 'periodicTable', defaultName: 'Periodic Table', defaultSize: { width: 1000, height: 720 }, minSize: { width: 860, height: 680 } },
  { id: 'desmos', nameKey: 'desmos', defaultName: 'Graphs', defaultSize: { width: 960, height: 650 }, minSize: { width: 710, height: 520 } },
  { id: 'formulas', nameKey: 'formulas', defaultName: 'Formulas', defaultSize: { width: 680, height: 620 }, minSize: { width: 420, height: 480 } },
  { id: 'integrals', nameKey: 'integrals', defaultName: 'Integrals', defaultSize: { width: 640, height: 660 }, minSize: { width: 520, height: 600 } },
  { id: 'converter', nameKey: 'converter', defaultName: 'Converter', defaultSize: { width: 460, height: 580 }, minSize: { width: 420, height: 520 } },

  { id: 'worldClock', nameKey: 'dlc_worldClock_name', defaultName: 'World Clock', defaultSize: { width: 500, height: 480 }, minSize: { width: 400, height: 360 } },
  { id: 'devTools', nameKey: 'dlc_devTools_name', defaultName: 'Dev Tools', defaultSize: { width: 900, height: 650 }, minSize: { width: 560, height: 480 } },
  { id: 'autoclicker', nameKey: 'autoclicker', defaultName: 'Auto Clicker', defaultSize: { width: 600, height: 680 }, minSize: { width: 540, height: 500 } },
  { id: 'numismatics', nameKey: 'numismatics_title', defaultName: 'Numismatics', defaultSize: { width: 540, height: 700 }, minSize: { width: 420, height: 560 } },
  { id: 'humanTyper', nameKey: 'htTitle', defaultName: 'Human Typer', defaultSize: { width: 520, height: 540 }, minSize: { width: 480, height: 460 } },
  { id: 'superHumanizer', nameKey: 'shTitle', defaultName: 'Super Humanizer', defaultSize: { width: 1150, height: 780 }, minSize: { width: 820, height: 560 } },
  { id: 'creatorStudio', nameKey: 'creatorStudio', defaultName: 'Creator Studio', defaultSize: { width: 640, height: 620 }, minSize: { width: 460, height: 480 } },
  { id: 'videoToGif', nameKey: 'dlc_videoToGif_name', defaultName: 'Video to GIF', defaultSize: { width: 760, height: 660 }, minSize: { width: 520, height: 500 } },

  { id: 'screenshot', nameKey: 'screenshot', defaultName: 'Screenshot', defaultSize: { width: 0, height: 0 }, minSize: { width: 0, height: 0 }, isUtility: true },
  { id: 'paint', nameKey: 'paint', defaultName: 'Image Editor', defaultSize: { width: 1200, height: 800 }, minSize: { width: 860, height: 600 }, isUtility: true },
  { id: 'image-editor', nameKey: 'image-editor', defaultName: 'Image Editor', defaultSize: { width: 1200, height: 800 }, minSize: { width: 860, height: 600 }, isUtility: true },

  { id: 'library', nameKey: 'libTitle', defaultName: 'Library', defaultSize: { width: 600, height: 500 }, minSize: { width: 600, height: 500 }, isUtility: true },
  { id: 'settings', nameKey: 'settings', defaultName: 'Settings', defaultSize: { width: 620, height: 620 }, minSize: { width: 590, height: 480 }, isUtility: true }
];

export function getToolConfig(id: string): ToolRegistryItem | undefined {
  return TOOLS_REGISTRY.find(t => t.id === id);
}
