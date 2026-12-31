import type { CompanionInputFieldDropdown, DropdownChoice } from '@companion-module/base'
import { splitRgb } from '@companion-module/base'

/**
 * The options Countdown lets a remote client set, named as in its API. The current value is in the
 * timers it sends, under the same name.
 */

export interface Timer {
	name: string
	windows?: { [windowId: string]: object }
}

export interface Timers {
	[key: string]: Timer
}

// The options always have text IDs, while a dropdown accepts numbers too
export type Choice = DropdownChoice & { id: string }

export const ALL_WINDOWS = 'all'
export const NO_TIMER = 'none'

export const TIMER_SWITCHES: Choice[] = [
	{ id: 'stopTimerAtZero', label: 'Stop timer at 0' },
	{ id: 'setTimeLive', label: 'Set time live' },
]

export const WINDOW_SWITCHES: Choice[] = [
	{ id: 'hidden', label: 'Window hidden' },
	{ id: 'alwaysOnTop', label: 'Window always on top' },
	{ id: 'show.timer', label: 'Show timer' },
	{ id: 'show.progress', label: 'Show progress' },
	{ id: 'show.clock', label: 'Show clock' },
	{ id: 'show.clockIcon', label: 'Show clock icon' },
	{ id: 'show.secondsOnClock', label: 'Show seconds on clock' },
	{ id: 'show.hours', label: 'Show hours' },
	{ id: 'show.minusSignOnExtra', label: 'Minus sign on extra' },
	{ id: 'messageBoxFixedHeight', label: 'Message box fixed height' },
	{ id: 'pulseAtZero', label: 'Pulse at zero' },
	{ id: 'use12HourClock', label: '12-hour clock' },
]

export const CONTENT_AT_RESET: Choice[] = [
	{ id: 'EMPTY', label: 'Empty' },
	{ id: 'TIME', label: 'Time' },
	{ id: 'FULL', label: 'Full' },
]

// Only the backgrounds can be transparent
const ALPHA_COLORS = ['colors.background', 'colors.resetBackground', 'colors.expiredBackground']

export const WINDOW_COLORS: Choice[] = [
	{ id: 'colors.background', label: 'Normal: background' },
	{ id: 'colors.text', label: 'Normal: text' },
	{ id: 'colors.progressBar', label: 'Normal: progress bar' },
	{ id: 'colors.progressBarTrack', label: 'Normal: progress track' },
	{ id: 'colors.clock', label: 'Normal: clock icon' },
	{ id: 'colors.clockText', label: 'Normal: clock text' },
	{ id: 'colors.resetBackground', label: 'Reset: background' },
	{ id: 'colors.resetText', label: 'Reset: text' },
	{ id: 'colors.resetProgressBar', label: 'Reset: progress bar' },
	{ id: 'colors.resetClock', label: 'Reset: clock icon' },
	{ id: 'colors.resetClockText', label: 'Reset: clock text' },
	{ id: 'colors.expiredBackground', label: 'Expired: background' },
	{ id: 'colors.expiredText', label: 'Expired: text' },
	{ id: 'colors.expiredProgressBar', label: 'Expired: progress bar' },
	{ id: 'colors.expiredClock', label: 'Expired: clock icon' },
	{ id: 'colors.expiredClockText', label: 'Expired: clock text' },
]

export function timerDropdown(timers: Timers): CompanionInputFieldDropdown<'timerId'> {
	const choices = Object.entries(timers).map(([id, timer]) => ({ id, label: timer.name }))
	return { id: 'timerId', type: 'dropdown', label: 'Timer', choices, default: choices[0]?.id ?? '' }
}

export function followTimerDropdown(timers: Timers): CompanionInputFieldDropdown<'followTimer'> {
	return {
		id: 'followTimer',
		type: 'dropdown',
		label: 'Timer to follow',
		choices: [{ id: NO_TIMER, label: 'None' }, ...timerDropdown(timers).choices],
		default: NO_TIMER,
	}
}

export function windowTarget(timerId: string, windowId: string): string {
	return `${timerId}/${windowId}`
}

// Timer and window are one choice, so a window can never be paired with the wrong timer
export function windowDropdown(timers: Timers): CompanionInputFieldDropdown<'window'> {
	const choices = Object.entries(timers).flatMap(([timerId, timer]) => [
		{ id: windowTarget(timerId, ALL_WINDOWS), label: `${timer.name}: all windows` },
		...Object.keys(timer.windows ?? {}).map((windowId, index) => ({
			id: windowTarget(timerId, windowId),
			label: `${timer.name}: window ${index + 1}`,
		})),
	])
	return { id: 'window', type: 'dropdown', label: 'Window', choices, default: choices[0]?.id ?? '' }
}

function parseTarget(target: string): { timerId: string; windowId: string } {
	const [timerId, windowId] = target.split('/')
	return { timerId, windowId: windowId || ALL_WINDOWS }
}

export function timerPath(timerId: string, command: string): string {
	return `/timer/${encodeURIComponent(timerId)}/${command}`
}

export function timerOptionPath(timerId: string, option: string, value: string): string {
	return timerPath(timerId, `option/${encodeURIComponent(option)}/${encodeURIComponent(value)}`)
}

export function windowOptionPath(target: string, option: string, value: string): string {
	const { timerId, windowId } = parseTarget(target)
	return `/timer/${encodeURIComponent(timerId)}/window/${encodeURIComponent(windowId)}/option/${encodeURIComponent(option)}/${encodeURIComponent(value)}`
}

export function toCountdownColor(option: string, color: number | string): string {
	const { r, g, b, a } = splitRgb(color)
	const components = ALPHA_COLORS.includes(option) ? [r, g, b, Math.round((a ?? 1) * 255)] : [r, g, b]
	return components.map((component) => component.toString(16).padStart(2, '0')).join('')
}

function readPath(source: unknown, path: string): unknown {
	return path
		.split('.')
		.reduce<unknown>(
			(value, key) =>
				typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined,
			source,
		)
}

export function timerOptionIs(timers: Timers, timerId: string, option: string, expected: unknown): boolean {
	const timer = timers[timerId]
	return timer !== undefined && (readPath(timer, option) ?? null) === expected
}

// With all the windows as target, every one of them has to match
export function windowOptionIs(timers: Timers, target: string, option: string, expected: unknown): boolean {
	const { timerId, windowId } = parseTarget(target)
	const windows = Object.entries(timers[timerId]?.windows ?? {}).filter(
		([id]) => windowId === ALL_WINDOWS || id === windowId,
	)
	return windows.length > 0 && windows.every(([, window]) => readPath(window, option) === expected)
}
