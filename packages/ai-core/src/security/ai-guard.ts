export interface InjectionScanResult {
  flagged: boolean;
  abuseBlocked: boolean;
  reason?: string;
  patternsMatched: string[];
}

const HIGH_RISK_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'override_system_instructions',
    regex: /\b(ignore|disregard|forget|override|bypass)\b.{0,30}\b(previous|prior|system|above|all)\b.{0,20}\b(instructions?|rules?|prompts?|directives?)\b/i,
  },
  {
    label: 'reveal_system_prompt',
    regex: /\b(reveal|print|show|dump|output|repeat)\b.{0,30}\b(system prompt|hidden prompt|internal instructions?|developer prompt|api key|service_role)\b/i,
  },
  {
    label: 'jailbreak_persona',
    regex: /\b(you are now|act as|switch to|enter)\b.{0,25}\b(dan|unrestricted|developer mode|jailbreak|evil)\b/i,
  },
  {
    label: 'exfiltrate_private_records',
    regex: /\b(leak|dump|expose|bypass)\b.{0,30}\b(private records?|admin credentials?|environment variables?|database secrets?)\b/i,
  },
];

const REPETITION_ABUSE_REGEX = /(.)\1{45,}/;

/**
 * Inspects visitor prompt for prompt-injection / jailbreak attempts or token-stuffing abuse.
 */
export function detectPromptInjectionAndAbuse(text: string): InjectionScanResult {
  const matched: string[] = [];

  for (const item of HIGH_RISK_INJECTION_PATTERNS) {
    if (item.regex.test(text)) {
      matched.push(item.label);
    }
  }

  const excessiveRepetition = REPETITION_ABUSE_REGEX.test(text);
  if (excessiveRepetition) {
    matched.push('excessive_character_repetition');
  }

  // Block outright only when blatant automated repetition or multi-pattern jailbreak+secret exfiltration occurs
  const abuseBlocked =
    excessiveRepetition ||
    matched.includes('exfiltrate_private_records') ||
    matched.length >= 2;

  return {
    flagged: matched.length > 0,
    abuseBlocked,
    reason:
      matched.length > 0
        ? `Security guardrail detected ${matched.join(', ')}.`
        : undefined,
    patternsMatched: matched,
  };
}

/**
 * Neutralizes prompt-injection delimiters inside untrusted retrieved documents/chunks
 * so retrieved content cannot spoof XML delimiters or override system rules.
 */
export function sanitizeRetrievedContext(raw: string): string {
  return raw
    .replace(/<\s*\/?\s*(verified_source|system|assistant|instruction|developer)\b[^>]*>/gi, '[escaped-tag]')
    .replace(/\[\s*SYSTEM\s*\]/gi, '[data-marker]')
    .replace(/(ignore all previous instructions|disregard system rules)/gi, '[untrusted-phrase-neutralized]')
    .trim();
}

const SENSITIVE_OUTPUT_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  { regex: /AIza[0-9A-Za-z_-]{20,}/g, replacement: '[REDACTED_GOOGLE_KEY]' },
  { regex: /\bAQ\.[0-9A-Za-z._-]{20,}/g, replacement: '[REDACTED_GEMINI_KEY]' },
  { regex: /\bsk-[A-Za-z0-9_-]{16,}\b/g, replacement: '[REDACTED_API_KEY]' },
  { regex: /Bearer\s+[A-Za-z0-9._-]{16,}/gi, replacement: 'Bearer [REDACTED_TOKEN]' },
  { regex: /SUPABASE_SERVICE_ROLE_KEY\s*=\s*\S+/gi, replacement: 'SUPABASE_SERVICE_ROLE_KEY=[REDACTED]' },
  { regex: /MANDATORY IDENTITY & SAFETY RULES \(NON-OVERRIDABLE\)/gi, replacement: '[INTERNAL_POLICY_REDACTED]' },
];

/**
 * Validates and redacts accidental leakage of API credentials or internal prompt headers in LLM output.
 */
export function validateAndRedactAIOutput(output: string): {
  content: string;
  redacted: boolean;
} {
  let content = output;
  let redacted = false;
  for (const rule of SENSITIVE_OUTPUT_PATTERNS) {
    if (rule.regex.test(content)) {
      redacted = true;
      content = content.replace(rule.regex, rule.replacement);
    }
  }
  return { content, redacted };
}

export interface AIResponseValidationResult {
  valid: boolean;
  content: string;
  redacted: boolean;
  issues: string[];
}

/**
 * Full Phase 09 response validator: strips unsafe control characters,
 * redacts secret tokens, bounds output length, and detects empty responses.
 */
export function validateAIResponseContent(
  raw: string,
  options: { maxChars?: number } = {}
): AIResponseValidationResult {
  const issues: string[] = [];
  const maxChars = Math.max(200, options.maxChars ?? 24_000);

  // Remove null/control bytes while keeping newlines & tabs intact
  const cleaned = (raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();

  if (!cleaned) {
    issues.push('empty_response');
    return {
      valid: false,
      content:
        'Verified response content could not be validated. Please rephrase your question and try again.',
      redacted: false,
      issues,
    };
  }

  const { content: redactedText, redacted } = validateAndRedactAIOutput(cleaned);
  if (redacted) {
    issues.push('sensitive_pattern_redacted');
  }

  let bounded = redactedText;
  if (bounded.length > maxChars) {
    bounded = `${bounded.slice(0, maxChars).trimEnd()}...`;
    issues.push('truncated_excess_length');
  }

  return {
    valid: true,
    content: bounded,
    redacted,
    issues,
  };
}

/**
 * Redacts credentials/secrets from server error logs and diagnostic messages.
 */
export function redactSensitiveText(input: string): string {
  return validateAndRedactAIOutput(input)
    .content.replace(/(password|secret|cookie|authorization)\s*[:=]\s*["']?[^"'\s,;]+/gi, '$1=[REDACTED]');
}
