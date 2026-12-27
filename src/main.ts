import { InstanceBase, InstanceStatus } from '@companion-module/base'
import { GetConfigFields, type ModuleConfig, type ModuleTypes } from './config.js'
import { UpdateVariableDefinitions, timerProgress } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { UpdateActions } from './actions.js'
import { OPTION_FEEDBACKS, UpdateFeedbacks } from './feedbacks.js'
import type { Timers } from './options.js'
import WebSocket from 'ws'
import { UpdatePresets } from './presets.js'
import type { CompanionVariableValues, SomeCompanionConfigField } from '@companion-module/base'

export interface TimerState {
	state: string
	setTime: number
	setTimeHms: string
	setTimeMs: string
	setTimeH: string
	setTimeM: string
	setTimeS: string
	currentTimeHms?: string
	currentTimeMs?: string
	currentTimeH?: string
	currentTimeM?: string
	currentTimeS?: string
	currentTime?: number
	timeSetOnCurrentTimer?: number
	timeSetOnCurrentTimerHms?: string
	timeSetOnCurrentTimerMs?: string
	timeSetOnCurrentTimerH?: string
	timeSetOnCurrentTimerM?: string
	timeSetOnCurrentTimerS?: string
	timerEndsAt?: string
	ownEndsAt?: string
}

interface TimerStates {
	[key: string]: TimerState
}

export default class ModuleInstance extends InstanceBase<ModuleTypes> {
	config!: ModuleConfig // Setup in init()
	timers: Timers = {}
	ws: WebSocket | null = null
	reconnectTimer: NodeJS.Timeout | null = null
	states: TimerStates = {}
	// The timers and windows the current definitions were made for
	definedFor: string | null = null

	constructor(internal: unknown) {
		super(internal)
	}

	async init(config: ModuleConfig): Promise<void> {
		this.log('info', 'Countdown init')
		this.config = config
		await this.configUpdated(config)

		if (await this.loadTimers()) {
			this.log('debug', 'Countdown module initiated')
			this.updateStatus(InstanceStatus.Ok)
		} else {
			this.updateStatus(InstanceStatus.ConnectionFailure)
		}
	}

	// Sent again whenever any setting changes: the definitions only depend on which timers and windows
	// exist, so they are left alone when it is just an option
	applyTimers(timers: Timers): void {
		this.timers = timers

		const shape = JSON.stringify(
			Object.entries(timers).map(([id, timer]) => [id, timer.name, Object.keys(timer.windows ?? {})]),
		)
		if (shape !== this.definedFor) {
			this.updateModule()
			this.definedFor = shape
		}

		this.checkFeedbacks(...OPTION_FEEDBACKS)
	}

	applyTimerState(update: TimerState & { timerId: string }): void {
		this.states[update.timerId] = {
			...this.states[update.timerId],
			...update,
		}

		if ('state' in update) {
			this.checkFeedbacks('timer_state', 'state_color', 'progress_bar')
		}

		if ('timeSetOnCurrentTimer' in update && 'currentTime' in update) {
			this.checkFeedbacks('progress_bar')
		}

		this.updateTimerVariables(update.timerId, update)
	}

	updateTimerVariables(timerId: string, state: TimerState): void {
		const variableValues: CompanionVariableValues = {
			[`${timerId}-progress`]: timerProgress(this.states[timerId]),
		}
		Object.entries(state).forEach(([key, value]) => {
			if (key === 'timerId') return
			variableValues[`${timerId}-${key}`] = value
		})
		this.setVariableValues(variableValues)
	}

	updateModule(): void {
		this.updateVariableDefinitions()
		// Defining the variables resets them, and a timer that is not running sends no update to fix that
		Object.keys(this.timers).forEach((timerId) => {
			if (this.states[timerId]) this.updateTimerVariables(timerId, this.states[timerId])
		})
		this.updateActions()
		this.updateFeedbacks()
		this.updatePresets()
	}

	// When module gets deleted
	async destroy(): Promise<void> {
		this.log('debug', 'destroy')
		this.closeWebSocket()
		this.updateStatus(InstanceStatus.Disconnected, 'Disabled')
	}

	// A discovered device takes precedence over the manual IP/port
	getTarget(): { ip: string; port: number } {
		const bonjourHost = this.config.bonjourHost
		if (bonjourHost) {
			const separator = bonjourHost.lastIndexOf(':')
			return {
				ip: bonjourHost.slice(0, separator),
				port: Number(bonjourHost.slice(separator + 1)),
			}
		}
		return { ip: this.config.ip, port: this.config.port }
	}

	async loadTimers(): Promise<boolean> {
		const { ip, port } = this.getTarget()
		try {
			const response = await fetch(`http://${ip}:${port}/timers`)
			this.applyTimers((await response.json()) as Timers)
			return true
		} catch (error: any) {
			this.log('error', `Could not load the timers: ${error.message}`)
			return false
		}
	}

	async configUpdated(config: ModuleConfig): Promise<void> {
		this.config = config
		this.initWebSocket()
		this.updateStatus(InstanceStatus.Ok)
	}

	// Return config fields for web config
	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	updateActions(): void {
		UpdateActions(this)
	}

	updateFeedbacks(): void {
		UpdateFeedbacks(this)
	}

	updateVariableDefinitions(): void {
		UpdateVariableDefinitions(this)
	}

	updatePresets(): void {
		UpdatePresets(this)
	}

	closeWebSocket(): void {
		if (this.reconnectTimer) {
			clearTimeout(this.reconnectTimer)
			this.reconnectTimer = null
		}
		const socket = this.ws
		this.ws = null
		socket?.close(1000)
	}

	initWebSocket(): void {
		this.closeWebSocket()
		const { ip, port } = this.getTarget()
		this.updateStatus(InstanceStatus.Connecting)
		if (!ip || !port) {
			this.updateStatus(InstanceStatus.BadConfig, `Configuration error - no WebSocket host and/or port defined`)
			return
		}

		const socket = new WebSocket(`ws://${ip}:${port}/ws`)
		this.ws = socket
		// A socket that was replaced or closed on purpose must not touch the status or reconnect
		const isCurrent = () => this.ws === socket

		socket.on('open', () => {
			if (!isCurrent()) return
			this.log('debug', `Connection opened`)
			this.updateStatus(InstanceStatus.Ok)
		})
		socket.on('close', (code) => {
			if (!isCurrent()) return
			this.log('debug', `Connection closed with code ${code}`)
			this.updateStatus(InstanceStatus.ConnectionFailure, `Connection closed with code ${code}`)
			this.maybeReconnect()
		})

		socket.on('message', (data) => {
			if (isCurrent()) this.messageReceivedFromWebSocket(data)
		})

		socket.on('error', (data) => {
			if (!isCurrent()) return
			this.log('error', `WebSocket error: ${data}`)
			this.maybeReconnect()
		})
	}

	maybeReconnect(): void {
		if (!this.reconnectTimer) {
			this.reconnectTimer = setTimeout(() => {
				this.initWebSocket()
			}, 5000)
		}
	}

	messageReceivedFromWebSocket(data: WebSocket.RawData): void {
		const text = (data as Buffer).toString()
		let msgValue
		try {
			msgValue = JSON.parse(text)
		} catch {
			return
		}
		this.log('debug', `Message received: ${text}`)

		const update = msgValue.update

		if (msgValue.type === 'timerEngine') {
			this.log('debug', 'Timer Engine update')
			this.applyTimerState(update)
		} else if (msgValue.type === 'config') {
			this.applyTimers(update as Timers)
		} else if (msgValue.type === 'snapshot') {
			// Everything at once on connection, so nothing is stale after a reconnection
			this.applyTimers(update.timers as Timers)
			Object.entries(update.timerEngine as TimerStates).forEach(([timerId, state]) => {
				this.applyTimerState({ ...state, timerId })
			})
		}
	}
}

export { UpgradeScripts }
