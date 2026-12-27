import type { CompanionVariableValues, JsonObject, SomeCompanionConfigField } from '@companion-module/base'
import { Regex } from '@companion-module/base'
import type { ActionsSchema } from './actions.js'
import type { FeedbacksSchema } from './feedbacks.js'

export interface ModuleConfig extends JsonObject {
	bonjourHost: string | null
	ip: string
	port: number
}

export type ModuleTypes = {
	config: ModuleConfig
	secrets: undefined
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: CompanionVariableValues
}

export function GetConfigFields(): SomeCompanionConfigField[] {
	return [
		{
			type: 'bonjour-device',
			id: 'bonjourHost',
			label: 'Countdown',
			description: 'Requires Countdown v1.4.0 or later with network discovery enabled',
			width: 12,
			disableAutoExpression: true,
		},
		{
			type: 'textinput',
			id: 'ip',
			label: 'IP',
			width: 12,
			regex: Regex.IP,
			default: '127.0.0.1',
			isVisibleExpression: '!$(options:bonjourHost)',
		},
		{
			type: 'number',
			id: 'port',
			label: 'Port',
			width: 12,
			isVisibleExpression: '!$(options:bonjourHost)',
			min: 1,
			max: 65535,
			default: 6565,
		},
	]
}
