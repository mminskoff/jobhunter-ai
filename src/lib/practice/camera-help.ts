/** Says what is blocking the camera and exactly how to turn it on. Browsers report a block by the site's setting and a block by the computer with the same error name; only the message differs. */
export function cameraHelp(name: string, message: string, ua: string): string {
  if (name === "NotFoundError") return "We couldn't find a camera and microphone. Plug them in and try again, or answer by typing.";
  if (name === "NotReadableError") return "Another app may be using your camera. Close it and try again, or answer by typing.";
  if (name !== "NotAllowedError") return "The camera didn't start. Try again, or answer by typing.";
  const phone = /iPhone|iPad|Android/.test(ua);
  const mac = /Macintosh/.test(ua);
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "your browser";
  if (/system/i.test(message)) {
    return mac
      ? `Your Mac is blocking the camera or microphone for ${browser}. Open System Settings, then Privacy & Security. Turn on ${browser} under both Camera and Microphone. Then quit ${browser}, open it again, and come back here.`
      : `Your device is blocking the camera or microphone for ${browser}. Open your device's privacy settings, allow both for ${browser}, then open it again and come back here.`;
  }
  const steps = phone
    ? "Open this site's settings from the address bar and allow the camera and microphone."
    : browser === "Safari"
      ? "In the menu bar, choose Safari, then Settings for This Website. Set Camera and Microphone to Allow."
      : browser === "Chrome" || browser === "Edge"
        ? "Click the icon just left of the web address and turn on Camera and Microphone."
        : "Click the camera icon in the address bar and allow the camera and microphone.";
  const still = mac ? ` Still stuck? Your Mac may be blocking it: check System Settings, then Privacy & Security, then Camera and Microphone.` : "";
  return `The camera and microphone are blocked for this site. ${steps} Then reload this page and start again.${still} You can also answer by typing.`;
}
