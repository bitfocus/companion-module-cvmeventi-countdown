# CVM Eventi Countdown

This module allows companion to receive data from, and send commands to Countdown.

The module communicates with the installed Countdown application.

The module communicates using the HTTP protocol to send commands and WebSocket protocol to receive state updated (to update variables and feedbacks).

**Note that you'll need Companion v5.0 or later, and Countdown v0.0.14 or later to allow for Companion control.**

Full details of Countdown can be found at https://github.com/CVMEventi/Countdown.

## Network discovery

Countdown v1.4.0 and later announce themselves on the local network via Bonjour/mDNS (Settings → Remote → Protocols → Network discovery). Running instances will appear in the **Countdown** dropdown of the connection settings; select one to connect without entering an IP and port. Choose **Manual** to enter them yourself, e.g. when discovery isn't available on your network.

## Options

With a Countdown version later than v1.6.0, the module can also change the options of timers and windows: show or hide a window, the clock or the progress bar, change colors, content at reset, follow timer and more. Changes are saved in Countdown.

- **Actions** are named _Timer option_ and _Window option_. A window option can be set on one window or on all the windows of a timer. Toggling all the windows leaves them the same: off if the option was on everywhere, on otherwise.
- **Feedbacks** with the same names show the current value. With all the windows, the option has to be on in every one.
- **Presets** to toggle each option are under _Options_.

## Showing the time

The _Current time_ presets are layered buttons with the color of the timer state, and one of them has a progress bar. To make your own, use the _Timer state_ feedback for the colors, and a gauge with the `progress` variable of the timer for the bar.

The _Countdown State_ and _Progress Bar_ feedbacks keep working on existing buttons. Companion discourages feedbacks of this kind and may remove support for them in the future, so prefer the above for new buttons.
