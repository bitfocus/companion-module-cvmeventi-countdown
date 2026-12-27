import type {
	CompanionPresetDefinition,
	CompanionPresetDefinitions,
	CompanionPresetGroup,
	CompanionPresetSection,
} from '@companion-module/base'
import type { ModuleTypes } from './config.js'
import type ModuleInstance from './main.js'
import { combineRgb } from '@companion-module/base'
import { ALL_WINDOWS, TIMER_SWITCHES, WINDOW_SWITCHES, windowTarget } from './options.js'

const black = combineRgb(0, 0, 0)
const white = combineRgb(255, 255, 255)
const green = combineRgb(0, 128, 0)
const grey = combineRgb(72, 72, 72)
const yellow = combineRgb(255, 255, 0)
const red = combineRgb(255, 0, 0)

const STATE_STYLES = [
	{ state: 'RUNNING', color: white, background: green },
	{ state: 'PAUSED', color: white, background: grey },
	{ state: 'EXPIRING', color: black, background: yellow },
	{ state: 'EXPIRED', color: white, background: red },
]

// Shows a variable of the timer, on the color of its state
function displayPreset(
	timerId: string,
	name: string,
	variable: string,
	fontsize: number,
	withProgress = false,
): CompanionPresetDefinition<ModuleTypes> {
	const timerVariable = (id: string) => `$(cvmeventi-countdown:$(local:timer)-${id})`

	return {
		name,
		type: 'layered',
		elements: [
			{ id: 'background', name: 'Background', type: 'box', color: black },
			{
				id: 'text',
				name: 'Text',
				type: 'text',
				text: timerVariable(variable),
				fontsize,
				color: white,
				...(withProgress ? { height: 75 } : {}),
			},
			...(withProgress
				? [
						{
							id: 'progress',
							name: 'Progress',
							type: 'gauge' as const,
							x: 8,
							y: 76,
							width: 84,
							height: 12,
							// Expressions only read nested variables through parseVariables
							value: { isExpression: true as const, value: `parseVariables('${timerVariable('progress')}')` },
							stops: [
								{
									value: 0,
									// White does not show on the yellow of an expiring timer
									color: {
										isExpression: true as const,
										value: `parseVariables('${timerVariable('state')}') == 'Expiring' ? ${black} : ${white}`,
									},
									gradient: false,
								},
							],
							trackStyle: 'dimmed' as const,
						},
					]
				: []),
		],
		steps: [{ down: [], up: [] }],
		feedbacks: STATE_STYLES.map(({ state, color, background }) => ({
			feedbackId: 'timer_state',
			options: { timerId: { isExpression: true, value: '$(local:timer)' }, state },
			styleOverrides: [
				{ elementId: 'background', elementProperty: 'color', override: background },
				{ elementId: 'text', elementProperty: 'color', override: color },
			],
		})),
		localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
	}
}

export function UpdatePresets(self: ModuleInstance): void {
	const presets: CompanionPresetDefinitions<ModuleTypes> = {}

	const minutes = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]

	Object.keys(self.timers).forEach((timerId) => {
		// Time Presets (set only)
		minutes.forEach((minute) => {
			presets[`${timerId}-timePreset${minute}`] = {
				//category: `${self.timers[key].name}: Time Presets`,
				feedbacks: [],
				name: `${minute}m`,
				type: 'simple',
				style: {
					text: `${minute}`,
					size: '30',
					color: white,
					bgcolor: black,
				},
				steps: [
					{
						down: [
							{
								actionId: 'set',
								options: {
									timerId: { isExpression: true, value: `$(local:timer)` },
									hours: minute > 59 ? 1 : 0,
									minutes: minute < 60 ? minute : 0,
									seconds: 0,
								},
							},
						],
						up: [],
					},
				],
				localVariables: [
					{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' },
				],
			}
		})

		// Time Presets (auto start)
		minutes.forEach((minute) => {
			presets[`${timerId}-timePresetAS${minute}`] = {
				//category: `${self.timers[key].name}: Time Presets (auto start)`,
				feedbacks: [],
				name: `${minute}m`,
				type: 'simple',
				style: {
					text: `${minute}`,
					size: '30',
					color: white,
					bgcolor: black,
				},
				steps: [
					{
						down: [
							{
								actionId: 'set',
								options: {
									timerId: { isExpression: true, value: `$(local:timer)` },
									hours: minute > 59 ? 1 : 0,
									minutes: minute < 60 ? minute : 0,
									seconds: 0,
								},
							},
							{
								actionId: 'start',
								delay: 100,
								options: { timerId: { isExpression: true, value: `$(local:timer)` } },
							},
						],
						up: [],
					},
				],
				localVariables: [
					{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' },
				],
			}
		})

		TIMER_SWITCHES.forEach(({ id: option, label }) => {
			const timer = { isExpression: true, value: `$(local:timer)` } as const
			presets[`${timerId}-option-${option}`] = {
				name: `Toggle: ${label}`,
				type: 'simple',
				style: { text: label, size: '14', color: white, bgcolor: black },
				steps: [
					{
						down: [{ actionId: 'set-timer-switch', options: { timerId: timer, option, value: 'toggle' } }],
						up: [],
					},
				],
				feedbacks: [
					{
						feedbackId: 'timer_switch',
						options: { timerId: timer, option },
						style: { color: white, bgcolor: green },
					},
				],
				localVariables: [
					{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' },
				],
			}
		})

		WINDOW_SWITCHES.forEach(({ id: option, label }) => {
			const window = windowTarget(timerId, ALL_WINDOWS)
			presets[`${timerId}-option-${option}`] = {
				name: `Toggle on all windows: ${label}`,
				type: 'simple',
				style: { text: label, size: '14', color: white, bgcolor: black },
				steps: [
					{
						down: [{ actionId: 'set-window-switch', options: { window, option, value: 'toggle' } }],
						up: [],
					},
				],
				feedbacks: [
					{
						feedbackId: 'window_switch',
						options: { window, option },
						style: { color: white, bgcolor: green },
					},
				],
			}
		})

		presets[`${timerId}-startTimer`] = {
			//category: `${self.timers[key].name}: Control`,
			feedbacks: [],
			name: 'Start Timer',
			type: 'simple',
			style: {
				text: '⏵',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'start',
							options: { timerId: { isExpression: true, value: `$(local:timer)` } },
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-pauseTimer`] = {
			//category: `${self.timers[key].name}: Control`,
			feedbacks: [],
			name: 'Pause Timer',
			type: 'simple',
			style: {
				text: '⏸',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'pause',
							options: { timerId: { isExpression: true, value: `$(local:timer)` } },
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-toggleTimer`] = {
			//category: `${self.timers[key].name}: Control`,
			feedbacks: [],
			name: 'Toggle Pause/Resume Timer',
			type: 'simple',
			style: {
				text: '⏯',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'toggle',
							options: { timerId: { isExpression: true, value: `$(local:timer)` } },
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-resumeTimer`] = {
			//category: `${self.timers[key].name}: Control`,
			feedbacks: [],
			name: 'Resume Timer',
			type: 'simple',
			style: {
				text: 'Resume',
				size: '18',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'resume',
							options: { timerId: { isExpression: true, value: `$(local:timer)` } },
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-resetTimer`] = {
			//category: `${self.timers[key].name}: Control`,
			feedbacks: [],
			name: 'Reset Timer',
			type: 'simple',
			style: {
				text: 'Reset',
				size: '18',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'reset',
							options: { timerId: { isExpression: true, value: `$(local:timer)` } },
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogSetTimerPlus1`] = {
			//category: `${self.timers[key].name}: Jog Set Timer`,
			feedbacks: [],
			name: '+1 Jog Set Timer',
			type: 'simple',
			style: {
				text: '+1',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-set',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: 1,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogSetTimerPlus5`] = {
			//category: `${self.timers[key].name}: Jog Set Timer`,
			feedbacks: [],
			name: '+5 Jog Set Timer',
			type: 'simple',
			style: {
				text: '+5',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-set',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: 5,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogSetTimerPlus10`] = {
			//category: `${self.timers[key].name}: Jog Set Timer`,
			feedbacks: [],
			name: '+10 Jog Set Timer',
			type: 'simple',
			style: {
				text: '+10',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-set',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: 10,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogSetTimerMinus1`] = {
			//category: `${self.timers[key].name}: Jog Set Timer`,
			feedbacks: [],
			name: '-1 Jog Set Timer',
			type: 'simple',
			style: {
				text: '-1',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-set',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: -1,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}

		presets[`${timerId}-jogSetTimerMinus5`] = {
			//category: `${self.timers[key].name}: Jog Set Timer`,
			feedbacks: [],
			name: '-5 Jog Set Timer',
			type: 'simple',
			style: {
				text: '-5',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-set',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: -5,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogSetTimerMinus10`] = {
			//category: `${self.timers[key].name}: Jog Set Timer`,
			feedbacks: [],
			name: '-10 Jog Set Timer',
			type: 'simple',
			style: {
				text: '-10',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-set',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: -10,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogCurrentTimerPlus1`] = {
			//category: `${self.timers[key].name}: Jog Current Timer`,
			feedbacks: [],
			name: '+1 Jog Current Timer',
			type: 'simple',
			style: {
				text: '+1',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-current',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: 1,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogCurrentTimerPlus5`] = {
			//category: `${self.timers[key].name}: Jog Current Timer`,
			feedbacks: [],
			name: '+5 Jog Current Timer',
			type: 'simple',
			style: {
				text: '+5',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-current',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: 5,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogCurrentTimerPlus10`] = {
			//category: `${self.timers[key].name}: Jog Current Timer`,
			feedbacks: [],
			name: '+10 Jog Current Timer',
			type: 'simple',
			style: {
				text: '+10',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-current',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: 10,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogCurrentTimerMinus1`] = {
			//category: `${self.timers[key].name}: Jog Current Timer`,
			feedbacks: [],
			name: '-1 Jog Current Timer',
			type: 'simple',
			style: {
				text: '-1',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-current',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: -1,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogCurrentTimerMinus5`] = {
			//category: `${self.timers[key].name}: Jog Current Timer`,
			feedbacks: [],
			name: '-5 Jog Current Timer',
			type: 'simple',
			style: {
				text: '-5',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-current',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: -5,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-jogCurrentTimerMinus10`] = {
			//category: `${self.timers[key].name}: Jog Current Timer`,
			feedbacks: [],
			name: '-10 Jog Current Timer',
			type: 'simple',
			style: {
				text: '-10',
				size: '30',
				color: white,
				bgcolor: black,
			},
			steps: [
				{
					down: [
						{
							actionId: 'jog-current',
							options: {
								timerId: { isExpression: true, value: `$(local:timer)` },
								hours: 0,
								minutes: -10,
								seconds: 0,
							},
						},
					],
					up: [],
				},
			],
			localVariables: [{ variableType: 'simple', variableName: 'timer', startupValue: timerId, headline: 'Timer ID' }],
		}
		presets[`${timerId}-currentTimeHms`] = displayPreset(timerId, 'Current Time HH:MM:SS', 'currentTimeHms', 29)
		presets[`${timerId}-currentTimeMs`] = displayPreset(timerId, 'Current Time MM:SS', 'currentTimeMs', 50)
		presets[`${timerId}-currentTimeProgress`] = displayPreset(
			timerId,
			'Current Time MM:SS with progress',
			'currentTimeMs',
			50,
			true,
		)
		presets[`${timerId}-currentState`] = displayPreset(timerId, 'Current State', 'state', 100)
		presets[`${timerId}-setTimeHms`] = displayPreset(timerId, 'Set Time HH:MM:SS', 'setTimeHms', 29)
		presets[`${timerId}-setTimeMs`] = displayPreset(timerId, 'Set Time MM:SS', 'setTimeMs', 50)
	})

	const structure: CompanionPresetSection<ModuleTypes>[] = [
		{
			id: 'control',
			name: 'Control',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: [
						`${timerId}-startTimer`,
						`${timerId}-pauseTimer`,
						`${timerId}-toggleTimer`,
						`${timerId}-resumeTimer`,
						`${timerId}-resetTimer`,
					],
					id: `${timerId}-control`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'current-time',
			name: 'Current time',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: [
						`${timerId}-currentTimeHms`,
						`${timerId}-currentTimeMs`,
						`${timerId}-currentTimeProgress`,
						`${timerId}-currentState`,
					],
					id: `${timerId}-current-time`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'set-time',
			name: 'Set time',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: [`${timerId}-setTimeHms`, `${timerId}-setTimeMs`],
					id: `${timerId}-set-time`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'jog-current',
			name: 'Jog current time',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: [
						`${timerId}-jogCurrentTimerPlus1`,
						`${timerId}-jogCurrentTimerPlus5`,
						`${timerId}-jogCurrentTimerPlus10`,
						`${timerId}-jogCurrentTimerMinus1`,
						`${timerId}-jogCurrentTimerMinus5`,
						`${timerId}-jogCurrentTimerMinus10`,
					],
					id: `${timerId}-jog-current`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'jog-set',
			name: 'Jog set time',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: [
						`${timerId}-jogSetTimerPlus5`,
						`${timerId}-jogSetTimerPlus1`,
						`${timerId}-jogSetTimerPlus10`,
						`${timerId}-jogSetTimerMinus1`,
						`${timerId}-jogSetTimerMinus5`,
						`${timerId}-jogSetTimerMinus10`,
					],
					id: `${timerId}-jog-set`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'time-presets',
			name: 'Time presets',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: minutes.map((time) => `${timerId}-timePreset${time}`),
					id: `${timerId}-time-presets`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'time-presets-as',
			name: 'Time presets (auto start)',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: minutes.map((time) => `${timerId}-timePresetAS${time}`),
					id: `${timerId}-time-presets-as`,
					name: `${timer.name}`,
				}
			}),
		},
		{
			id: 'options',
			name: 'Options',
			definitions: Object.entries(self.timers).map(([timerId, timer]): CompanionPresetGroup<ModuleTypes> => {
				return {
					type: 'simple',
					presets: [...TIMER_SWITCHES, ...WINDOW_SWITCHES].map(({ id }) => `${timerId}-option-${id}`),
					id: `${timerId}-options`,
					name: `${timer.name}`,
				}
			}),
		},
	]

	self.setPresetDefinitions(structure, presets)
}
