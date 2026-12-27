import type ModuleInstance from './main.js'
import got from 'got'
import type {
	CompanionActionDefinitions,
	CompanionInputFieldDropdown,
	CompanionInputFieldNumber,
} from '@companion-module/base'
import { InstanceStatus } from '@companion-module/base'
import {
	CONTENT_AT_RESET,
	TIMER_SWITCHES,
	WINDOW_COLORS,
	WINDOW_SWITCHES,
	followTimerDropdown,
	timerDropdown,
	timerOptionPath,
	toCountdownColor,
	windowDropdown,
	windowOptionPath,
} from './options.js'

type TimerOptions = { timerId: string }
type TimeOptions = TimerOptions & { hours: number; minutes: number; seconds: number }

export type ActionsSchema = {
	start: { options: TimerOptions }
	pause: { options: TimerOptions }
	resume: { options: TimerOptions }
	toggle: { options: TimerOptions }
	reset: { options: TimerOptions }
	set: { options: TimeOptions }
	'jog-set': { options: TimeOptions }
	'jog-current': { options: TimeOptions }
	'set-message': { options: TimerOptions & { message: string } }
	'set-timer-switch': { options: TimerOptions & { option: string; value: string } }
	'set-timer-duration': { options: TimerOptions & { duration: number } }
	'set-follow-timer': { options: TimerOptions & { followTimer: string } }
	'set-window-switch': { options: { window: string; option: string; value: string } }
	'set-content-at-reset': { options: { window: string; content: string } }
	'set-window-color': { options: { window: string; option: string; color: number } }
}

// Countdown explains why it refused an option in the body of the response
function errorReason(body: unknown): string {
	if (typeof body !== 'string') return ''
	try {
		const { error } = JSON.parse(body) as { error?: string }
		return error ? `: ${error}` : ''
	} catch {
		return ''
	}
}

function timeFields(
	purpose: string,
	limits: { hours: number; minutes: number; seconds: number },
	allowNegative: boolean,
): CompanionInputFieldNumber<'hours' | 'minutes' | 'seconds'>[] {
	const defaults = { hours: 0, minutes: 5, seconds: 0 }
	const labels = { hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds' }

	return (['hours', 'minutes', 'seconds'] as const).map((unit) => ({
		type: 'number',
		label: labels[unit],
		id: unit,
		tooltip: `The number of ${unit} to ${purpose}`,
		min: allowNegative ? -limits[unit] : 0,
		max: limits[unit],
		default: defaults[unit],
		step: 1,
		range: false,
		asInteger: true,
	}))
}

export function UpdateActions(self: ModuleInstance): void {
	const doAction = async (path: string, signal: AbortSignal) => {
		const { ip, port } = self.getTarget()

		try {
			await got(`http://${ip}:${port}${path}`, { signal })

			self.updateStatus(InstanceStatus.Ok)
		} catch (e: any) {
			// The user stopped the actions: nothing is wrong with the connection
			if (signal.aborted) throw e

			self.log('error', `HTTP GET Request failed (${e.message})${errorReason(e.response?.body)}`)
			self.updateStatus(InstanceStatus.UnknownError, e.code)
		}
	}

	const timerIdOption = timerDropdown(self.timers)
	const windowOption = windowDropdown(self.timers)
	const limits = { hours: 23, minutes: 59, seconds: 59 }
	const setFields = timeFields('set to the time.', limits, false)
	const jogFields = timeFields('add to the time. Use negative numbers to remove time.', limits, true)
	const switchValueOption: CompanionInputFieldDropdown<'value'> = {
		id: 'value',
		type: 'dropdown',
		label: 'Value',
		choices: [
			{ id: 'toggle', label: 'Toggle' },
			{ id: 'true', label: 'On' },
			{ id: 'false', label: 'Off' },
		],
		default: 'toggle',
	}

	const actions: CompanionActionDefinitions<ActionsSchema> = {
		start: {
			name: 'Start Timer',
			options: [timerIdOption],
			callback: async ({ options }, { signal }) => doAction(`/timer/${options.timerId}/start`, signal),
		},
		pause: {
			name: 'Pause Timer',
			options: [timerIdOption],
			callback: async ({ options }, { signal }) => doAction(`/timer/${options.timerId}/pause`, signal),
		},
		resume: {
			name: 'Resume Timer',
			options: [timerIdOption],
			callback: async ({ options }, { signal }) => doAction(`/timer/${options.timerId}/resume`, signal),
		},
		toggle: {
			name: 'Toggle Pause/Resume',
			options: [timerIdOption],
			callback: async ({ options }, { signal }) => doAction(`/timer/${options.timerId}/toggle-pause`, signal),
		},
		reset: {
			name: 'Reset Timer',
			options: [timerIdOption],
			callback: async ({ options }, { signal }) => doAction(`/timer/${options.timerId}/reset`, signal),
		},
		set: {
			name: 'Set Time',
			options: [timerIdOption, ...setFields],
			callback: async ({ options: { timerId, hours, minutes, seconds } }, { signal }) =>
				doAction(`/timer/${timerId}/set/${hours}/${minutes}/${seconds}`, signal),
		},
		'jog-set': {
			name: 'Jog set time',
			options: [timerIdOption, ...jogFields],
			callback: async ({ options: { timerId, hours, minutes, seconds } }, { signal }) =>
				doAction(`/timer/${timerId}/jog-set/${hours}/${minutes}/${seconds}`, signal),
		},
		'jog-current': {
			name: 'Jog current time',
			options: [timerIdOption, ...jogFields],
			callback: async ({ options: { timerId, hours, minutes, seconds } }, { signal }) =>
				doAction(`/timer/${timerId}/jog-current/${hours}/${minutes}/${seconds}`, signal),
		},
		'set-message': {
			name: 'Set Message',
			options: [
				timerIdOption,
				{
					type: 'textinput',
					label: 'Message',
					id: 'message',
					tooltip: 'The message to show, empty to remove current',
					useVariables: true,
				},
			],
			callback: async ({ options }, { signal }) =>
				doAction(`/timer/${options.timerId}/message/${encodeURIComponent(options.message ?? '')}`, signal),
		},
		'set-timer-switch': {
			name: 'Timer option: on/off',
			options: [
				timerIdOption,
				{
					type: 'dropdown',
					label: 'Option',
					id: 'option',
					choices: TIMER_SWITCHES,
					default: TIMER_SWITCHES[0].id,
				},
				switchValueOption,
			],
			callback: async ({ options }, { signal }) =>
				doAction(timerOptionPath(options.timerId, options.option, options.value), signal),
		},
		'set-timer-duration': {
			name: 'Timer option: ms per second',
			options: [
				timerIdOption,
				{
					type: 'number',
					label: 'Ms per second',
					id: 'duration',
					tooltip: '1000 is real time',
					min: 1,
					max: 60000,
					default: 1000,
					step: 1,
					range: false,
					asInteger: true,
				},
			],
			callback: async ({ options }, { signal }) =>
				doAction(timerOptionPath(options.timerId, 'timerDuration', String(options.duration)), signal),
		},
		'set-follow-timer': {
			name: 'Timer option: follow timer',
			options: [timerIdOption, followTimerDropdown(self.timers)],
			callback: async ({ options }, { signal }) =>
				doAction(timerOptionPath(options.timerId, 'followTimer', options.followTimer), signal),
		},
		'set-window-switch': {
			name: 'Window option: on/off',
			options: [
				windowOption,
				{
					type: 'dropdown',
					label: 'Option',
					id: 'option',
					choices: WINDOW_SWITCHES,
					default: WINDOW_SWITCHES[0].id,
				},
				switchValueOption,
			],
			callback: async ({ options }, { signal }) =>
				doAction(windowOptionPath(options.window, options.option, options.value), signal),
		},
		'set-content-at-reset': {
			name: 'Window option: content at reset',
			options: [
				windowOption,
				{
					type: 'dropdown',
					label: 'Content',
					id: 'content',
					choices: CONTENT_AT_RESET,
					default: 'FULL',
				},
			],
			callback: async ({ options }, { signal }) =>
				doAction(windowOptionPath(options.window, 'contentAtReset', options.content), signal),
		},
		'set-window-color': {
			name: 'Window option: color',
			options: [
				windowOption,
				{
					type: 'dropdown',
					label: 'Color of',
					id: 'option',
					choices: WINDOW_COLORS,
					default: WINDOW_COLORS[0].id,
				},
				{
					type: 'colorpicker',
					label: 'Color',
					id: 'color',
					tooltip: 'Transparency only applies to backgrounds',
					default: 0,
					enableAlpha: true,
				},
			],
			callback: async ({ options }, { signal }) =>
				doAction(
					windowOptionPath(options.window, options.option, toCountdownColor(options.option, options.color)),
					signal,
				),
		},
	}

	self.setActionDefinitions(actions)
}
