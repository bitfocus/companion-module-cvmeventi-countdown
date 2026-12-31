const REQUEST_TIMEOUT_MS = 5000

// Countdown explains why it refused an option in the body of the response
function errorReason(body: string): string {
	try {
		const { error } = JSON.parse(body) as { error?: string }
		return error ? `: ${error}` : ''
	} catch {
		return ''
	}
}

// Returns the body, and rejects when Countdown is unreachable, too slow or answers with an error
export async function httpGet(url: string, signal?: AbortSignal): Promise<string> {
	const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	let response: Response
	let body: string
	try {
		response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
		body = await response.text()
	} catch (error: any) {
		// fetch only says "fetch failed", the reason is in the cause
		const reason = error.cause?.code ?? error.cause?.message ?? error.message
		throw new Error(reason, { cause: error })
	}
	if (!response.ok) throw new Error(`HTTP ${response.status}${errorReason(body)}`)
	return body
}
