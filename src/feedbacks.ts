import type { CompanionAdvancedFeedbackResult, CompanionFeedbackDefinitions } from '@companion-module/base'
import { combineRgb } from '@companion-module/base'
import type ModuleInstance from './main.js'
import { graphics } from 'companion-module-utils'
import { Buffer } from 'node:buffer'
import {
	type Choice,
	CONTENT_AT_RESET,
	NO_TIMER,
	TIMER_SWITCHES,
	WINDOW_SWITCHES,
	followTimerDropdown,
	timerDropdown,
	timerOptionIs,
	windowDropdown,
	windowOptionIs,
} from './options.js'

// The feedbacks that depend on the settings instead of the state of a timer
export const OPTION_FEEDBACKS = ['timer_switch', 'follow_timer', 'window_switch', 'content_at_reset'] as const

const black = combineRgb(0, 0, 0)
const white = combineRgb(255, 255, 255)
const green = combineRgb(0, 255, 0)
const grey = combineRgb(72, 72, 72)
const yellow = combineRgb(255, 255, 0)
const red = combineRgb(255, 0, 0)

const mapping: { [key: string]: string } = {
	'Not Running': 'NOT_RUNNING',
	Running: 'RUNNING',
	Expiring: 'EXPIRING',
	Expired: 'EXPIRED',
	Paused: 'PAUSED',
}

export const TIMER_STATES: Choice[] = [
	{ id: 'NOT_RUNNING', label: 'Not running' },
	{ id: 'RUNNING', label: 'Running' },
	{ id: 'PAUSED', label: 'Paused' },
	{ id: 'EXPIRING', label: 'Expiring' },
	{ id: 'EXPIRED', label: 'Expired' },
]

type StateColors = 'Running' | 'Paused' | 'Expiring' | 'Expired' | 'NotRunning'

export type FeedbacksSchema = {
	timer_state: { type: 'boolean'; options: { timerId: string; state: string } }
	state_color: {
		type: 'advanced'
		options: { timerId: string } & { [key in `col${StateColors}${'Fg' | 'Bg'}`]: number }
	}
	progress_bar: {
		type: 'advanced'
		options: {
			timerId: string
			hideWhenNotRunning: boolean
			runningColor: number
			expiringColor: number
			expiredColor: number
		}
	}
	timer_switch: { type: 'boolean'; options: { timerId: string; option: string } }
	follow_timer: { type: 'boolean'; options: { timerId: string; followTimer: string } }
	window_switch: { type: 'boolean'; options: { window: string; option: string } }
	content_at_reset: { type: 'boolean'; options: { window: string; content: string } }
}

export function UpdateFeedbacks(self: ModuleInstance): void {
	const timerIdOption = timerDropdown(self.timers)
	const windowOption = windowDropdown(self.timers)
	const defaultStyle = { color: white, bgcolor: green }
	const stateOf = (timerId: string) => mapping[self.states[timerId]?.state] ?? 'NOT_RUNNING'

	const feedbacks: CompanionFeedbackDefinitions<FeedbacksSchema> = {
		timer_state: {
			type: 'boolean',
			name: 'Timer state',
			description: 'Change the button when the timer is in this state',
			defaultStyle,
			options: [
				timerIdOption,
				{ type: 'dropdown', label: 'State', id: 'state', choices: TIMER_STATES, default: 'RUNNING' },
			],
			callback: ({ options }) => stateOf(options.timerId) === options.state,
		},
		state_color: {
			type: 'advanced',
			name: 'Countdown State',
			description:
				'Change button color on state change. For new buttons prefer Timer state, or the Current time presets',
			affectedProperties: ['color', 'bgcolor'],
			options: [
				timerIdOption,
				{
					type: 'colorpicker',
					label: 'Running state foreground',
					id: 'colRunningFg',
					default: white,
				},
				{
					type: 'colorpicker',
					label: 'Running state background',
					id: 'colRunningBg',
					default: green,
				},
				{
					type: 'colorpicker',
					label: 'Paused state foreground',
					id: 'colPausedFg',
					default: white,
				},
				{
					type: 'colorpicker',
					label: 'Paused state background',
					id: 'colPausedBg',
					default: grey,
				},
				{
					type: 'colorpicker',
					label: 'Expiring state foreground',
					id: 'colExpiringFg',
					default: black,
				},
				{
					type: 'colorpicker',
					label: 'Expiring state background',
					id: 'colExpiringBg',
					default: yellow,
				},
				{
					type: 'colorpicker',
					label: 'Expired state foreground',
					id: 'colExpiredFg',
					default: white,
				},
				{
					type: 'colorpicker',
					label: 'Expired state background',
					id: 'colExpiredBg',
					default: red,
				},
				{
					type: 'colorpicker',
					label: 'Not Running state foreground',
					id: 'colNotRunningFg',
					default: white,
				},
				{
					type: 'colorpicker',
					label: 'Not Running state background',
					id: 'colNotRunningBg',
					default: black,
				},
			],
			callback: (feedback): CompanionAdvancedFeedbackResult => {
				//console.log(`Check ${self.feedbackstate.colour}`);
				if (!Object.keys(self.states).includes(feedback.options.timerId)) {
					return {
						color: feedback.options.colNotRunningFg,
						bgcolor: feedback.options.colNotRunningBg,
					}
				}

				const state = mapping[self.states[feedback.options.timerId].state]

				if (state === 'RUNNING') {
					return {
						color: feedback.options.colRunningFg,
						bgcolor: feedback.options.colRunningBg,
					}
				} else if (state === 'PAUSED') {
					return {
						color: feedback.options.colPausedFg,
						bgcolor: feedback.options.colPausedBg,
					}
				} else if (state === 'EXPIRING') {
					return {
						color: feedback.options.colExpiringFg,
						bgcolor: feedback.options.colExpiringBg,
					}
				} else if (state === 'EXPIRED') {
					return {
						color: feedback.options.colExpiredFg,
						bgcolor: feedback.options.colExpiredBg,
					}
				} else if (state === 'NOT_RUNNING') {
					return {
						color: feedback.options.colNotRunningFg,
						bgcolor: feedback.options.colNotRunningBg,
					}
				}

				return {}
			},
		},
		progress_bar: {
			type: 'advanced',
			name: 'Progress Bar',
			description: 'Show a progress bar on button. For new buttons prefer the progress preset, which uses a gauge',
			affectedProperties: ['imageBuffer'],
			options: [
				timerIdOption,
				{
					id: 'hideWhenNotRunning',
					type: 'checkbox',
					label: 'Hide when not running',
					default: true,
				},
				{
					type: 'colorpicker',
					label: 'Running color',
					id: 'runningColor',
					default: white,
				},
				{
					type: 'colorpicker',
					label: 'Expiring color',
					id: 'expiringColor',
					default: white,
				},
				{
					type: 'colorpicker',
					label: 'Expired',
					id: 'expiredColor',
					default: white,
				},
			],
			callback: async (feedback) => {
				if (!Object.keys(self.states).includes(feedback.options.timerId)) {
					return {}
				}

				const state = mapping[self.states[feedback.options.timerId].state]

				if (feedback.options.hideWhenNotRunning && state === 'NOT_RUNNING') {
					return {}
				}

				const progress =
					(100 * self.states[feedback.options.timerId].currentTime!) /
					self.states[feedback.options.timerId].timeSetOnCurrentTimer!

				const isExpiring = state === 'EXPIRING'
				const isExpired = state === 'EXPIRED'
				let colors: graphics.BarColor[]

				if (isExpiring) {
					colors = [
						{
							size: 100,
							color: feedback.options.expiringColor,
							background: feedback.options.expiringColor,
							backgroundOpacity: 64,
						},
					]
				} else if (isExpired) {
					colors = [
						{
							size: 100,
							color: feedback.options.expiredColor,
							background: feedback.options.expiredColor,
							backgroundOpacity: 64,
						},
					]
				} else {
					colors = [
						{
							size: 100,
							color: feedback.options.runningColor,
							background: feedback.options.runningColor,
							backgroundOpacity: 64,
						},
					]
				}

				const options: graphics.OptionsBar = {
					width: feedback.image?.width ?? 0,
					height: feedback.image?.height ?? 0,
					colors: colors,
					barLength: 62,
					barWidth: 8,
					value: !isExpired ? progress : 100,
					type: 'horizontal',
					offsetX: 5,
					offsetY: (feedback.image?.height ?? 0) > 58 ? 62 : 48,
					opacity: 255,
				}

				return {
					imageBuffer: Buffer.from(graphics.bar(options)).toString('base64'),
				}
			},
		},

		timer_switch: {
			type: 'boolean',
			name: 'Timer option: is on',
			description: 'Change the button when a timer option is on',
			defaultStyle,
			options: [
				timerIdOption,
				{
					type: 'dropdown',
					label: 'Option',
					id: 'option',
					choices: TIMER_SWITCHES,
					default: TIMER_SWITCHES[0].id,
				},
			],
			callback: ({ options }) => timerOptionIs(self.timers, options.timerId, options.option, true),
		},
		follow_timer: {
			type: 'boolean',
			name: 'Timer option: follows timer',
			description: 'Change the button when a timer follows another one',
			defaultStyle,
			options: [timerIdOption, followTimerDropdown(self.timers)],
			callback: ({ options }) => {
				const followed = options.followTimer === NO_TIMER ? null : options.followTimer
				return timerOptionIs(self.timers, options.timerId, 'followTimer', followed)
			},
		},
		window_switch: {
			type: 'boolean',
			name: 'Window option: is on',
			description: 'Change the button when a window option is on. With all windows, it has to be on in every one',
			defaultStyle,
			options: [
				windowOption,
				{
					type: 'dropdown',
					label: 'Option',
					id: 'option',
					choices: WINDOW_SWITCHES,
					default: WINDOW_SWITCHES[0].id,
				},
			],
			callback: ({ options }) => windowOptionIs(self.timers, options.window, options.option, true),
		},
		content_at_reset: {
			type: 'boolean',
			name: 'Window option: content at reset',
			description: 'Change the button when this is the content shown at reset',
			defaultStyle,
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
			callback: ({ options }) => windowOptionIs(self.timers, options.window, 'contentAtReset', options.content),
		},
	}

	self.setFeedbackDefinitions(feedbacks)
}
