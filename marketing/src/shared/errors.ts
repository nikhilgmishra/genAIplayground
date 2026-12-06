/** Typed error with a stable reason code. Messages never carry asset text or contact data. */
export class MarketingError extends Error {
  constructor(
    readonly reasonCode: string,
    message: string = reasonCode,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Raised when a configuration would let fixtures or unsigned approvals reach a live environment. */
export class ConfigurationRejectedError extends MarketingError {
  constructor(readonly violations: string[]) {
    super("CONFIGURATION_REJECTED", `configuration rejected: ${violations.join("; ")}`);
  }
}
