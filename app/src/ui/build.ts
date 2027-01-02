import { isNative } from "../native/bridge";

const browser = {
  name: "Interactive build, milestone 2",
  about: "Every Bot, reply, file and app here is simulated.",
  simulated: true,
  localVoice: false,
  allowRules: true,
  desktopSettings: false,
  notes: {
    teach: "Recording a task arrives with the desktop build",
    newWindow: "Separate windows arrive with the desktop build",
  },
  routines: {
    note: "Nothing runs on a schedule in this demo. Run now plays a simulated run.",
  },
  reset: {
    note: "Replaces everything that Skydocked saved in this browser",
    text: "Start over? Your Bots, messages and settings in this browser are replaced with the first ones. Imported copies stay. You cannot undo this.",
  },
  conversationId: (botId: string) => `skydocked-demo-${botId}`,
  requestId: (itemId: string) => `demo-${itemId}`,
};

const desktop: typeof browser = {
  name: "Desktop build, milestone 3",
  about: "Conversations and routines run on agentd. The app switches in Manage are still examples.",
  simulated: false,
  localVoice: true,
  allowRules: false,
  desktopSettings: true,
  notes: {
    teach: "Recording a task is not available yet",
    newWindow: "Separate windows are not available yet",
  },
  routines: {
    note: "agentd runs routines on their schedule while it is running.",
  },
  reset: {
    note: "Empties every conversation and keeps only the Chief of Staff",
    text: "Start over? Every conversation is emptied. Routines you made here, meeting notes and Google Meet sign-ins are deleted. Only the Chief of Staff and imported copies stay, and your settings go back to how they first were. You cannot undo this.",
  },
  conversationId: (botId) => botId,
  requestId: (itemId) => itemId,
};

export const build = isNative ? desktop : browser;
