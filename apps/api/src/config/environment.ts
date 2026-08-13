type Environment = Record<string, string | undefined>;

function required(environment: Environment, key: string): string {
  const value = environment[key];

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

export function validateEnvironment(environment: Environment) {
  const apiPort = Number(environment.API_PORT ?? 4000);
  const accessTokenTtlSeconds = positiveInteger(
    environment.ACCESS_TOKEN_TTL_SECONDS,
    900,
    "ACCESS_TOKEN_TTL_SECONDS",
  );
  const refreshTokenTtlDays = positiveInteger(
    environment.REFRESH_TOKEN_TTL_DAYS,
    30,
    "REFRESH_TOKEN_TTL_DAYS",
  );
  const emailVerificationTtlMinutes = positiveInteger(
    environment.EMAIL_VERIFICATION_TTL_MINUTES,
    60,
    "EMAIL_VERIFICATION_TTL_MINUTES",
  );
  const adminMfaTtlMinutes = positiveInteger(
    environment.ADMIN_MFA_TTL_MINUTES,
    10,
    "ADMIN_MFA_TTL_MINUTES",
  );
  const uploadUrlTtlSeconds = positiveInteger(
    environment.S3_UPLOAD_URL_TTL_SECONDS,
    900,
    "S3_UPLOAD_URL_TTL_SECONDS",
  );
  const downloadUrlTtlSeconds = positiveInteger(
    environment.S3_DOWNLOAD_URL_TTL_SECONDS,
    300,
    "S3_DOWNLOAD_URL_TTL_SECONDS",
  );
  const inventoryHoldTtlMinutes = positiveInteger(
    environment.INVENTORY_HOLD_TTL_MINUTES,
    15,
    "INVENTORY_HOLD_TTL_MINUTES",
  );
  const minimumBookingLeadHours = positiveInteger(
    environment.MINIMUM_BOOKING_LEAD_HOURS,
    3,
    "MINIMUM_BOOKING_LEAD_HOURS",
  );
  const preparationBufferHours = positiveInteger(
    environment.PREPARATION_BUFFER_HOURS,
    3,
    "PREPARATION_BUFFER_HOURS",
  );
  const stripeCheckoutTtlMinutes = positiveInteger(
    environment.STRIPE_CHECKOUT_TTL_MINUTES,
    30,
    "STRIPE_CHECKOUT_TTL_MINUTES",
  );
  const lateReturnGraceMinutes = positiveInteger(
    environment.LATE_RETURN_GRACE_MINUTES,
    60,
    "LATE_RETURN_GRACE_MINUTES",
  );
  const noShowWaitHours = positiveInteger(
    environment.NO_SHOW_WAIT_HOURS,
    3,
    "NO_SHOW_WAIT_HOURS",
  );
  const smtpPort = positiveInteger(
    environment.SMTP_PORT,
    1025,
    "SMTP_PORT",
  );
  const emailDeliveryMode = environment.EMAIL_DELIVERY_MODE ?? "LOG";
  if (!["LOG", "SMTP"].includes(emailDeliveryMode)) {
    throw new Error("EMAIL_DELIVERY_MODE must be LOG or SMTP");
  }

  if (stripeCheckoutTtlMinutes < 30 || stripeCheckoutTtlMinutes > 1_440) {
    throw new Error(
      "STRIPE_CHECKOUT_TTL_MINUTES must be between 30 and 1440",
    );
  }

  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65_535) {
    throw new Error("API_PORT must be a valid TCP port");
  }

  return {
    ...environment,
    API_PORT: apiPort,
    ACCESS_TOKEN_TTL_SECONDS: accessTokenTtlSeconds,
    ADMIN_MFA_TTL_MINUTES: adminMfaTtlMinutes,
    API_PUBLIC_URL: required(environment, "API_PUBLIC_URL"),
    DATABASE_URL: required(environment, "DATABASE_URL"),
    EMAIL_VERIFICATION_TTL_MINUTES: emailVerificationTtlMinutes,
    EMAIL_DELIVERY_MODE: emailDeliveryMode,
    EMAIL_FROM: required(environment, "EMAIL_FROM"),
    ESEWA_PAYMENT_URL: required(environment, "ESEWA_PAYMENT_URL"),
    ESEWA_PRODUCT_CODE: required(environment, "ESEWA_PRODUCT_CODE"),
    ESEWA_SECRET_KEY: required(environment, "ESEWA_SECRET_KEY"),
    ESEWA_STATUS_URL: required(environment, "ESEWA_STATUS_URL"),
    JWT_ACCESS_SECRET: secret(environment, "JWT_ACCESS_SECRET"),
    JWT_REFRESH_SECRET: secret(environment, "JWT_REFRESH_SECRET"),
    LATE_RETURN_GRACE_MINUTES: lateReturnGraceMinutes,
    INVENTORY_HOLD_TTL_MINUTES: inventoryHoldTtlMinutes,
    MINIMUM_BOOKING_LEAD_HOURS: minimumBookingLeadHours,
    NO_SHOW_WAIT_HOURS: noShowWaitHours,
    PREPARATION_BUFFER_HOURS: preparationBufferHours,
    REDIS_URL: required(environment, "REDIS_URL"),
    REFRESH_TOKEN_TTL_DAYS: refreshTokenTtlDays,
    S3_ACCESS_KEY: required(environment, "S3_ACCESS_KEY"),
    S3_AUTO_CREATE_BUCKET: parseBoolean(
      environment.S3_AUTO_CREATE_BUCKET,
      true,
    ),
    S3_BUCKET: required(environment, "S3_BUCKET"),
    S3_DOWNLOAD_URL_TTL_SECONDS: downloadUrlTtlSeconds,
    S3_ENDPOINT: required(environment, "S3_ENDPOINT"),
    S3_FORCE_PATH_STYLE: parseBoolean(
      environment.S3_FORCE_PATH_STYLE,
      true,
    ),
    S3_REGION: required(environment, "S3_REGION"),
    S3_SECRET_KEY: required(environment, "S3_SECRET_KEY"),
    S3_UPLOAD_URL_TTL_SECONDS: uploadUrlTtlSeconds,
    SMTP_HOST: required(environment, "SMTP_HOST"),
    SMTP_PORT: smtpPort,
    SMTP_SECURE: parseBoolean(environment.SMTP_SECURE, false),
    STRIPE_CHECKOUT_TTL_MINUTES: stripeCheckoutTtlMinutes,
    STRIPE_SECRET_KEY: required(environment, "STRIPE_SECRET_KEY"),
    STRIPE_WEBHOOK_SECRET: required(environment, "STRIPE_WEBHOOK_SECRET"),
    WEB_URL: required(environment, "WEB_URL"),
  };
}

function positiveInteger(
  value: string | undefined,
  fallback: number,
  key: string,
): number {
  const parsed = Number(value ?? fallback);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${key} must be a positive integer`);
  }

  return parsed;
}

function secret(environment: Environment, key: string): string {
  const value = required(environment, key);

  if (value.length < 32) {
    throw new Error(`${key} must contain at least 32 characters`);
  }

  return value;
}

function parseBoolean(
  value: string | undefined,
  fallback: boolean,
): boolean {
  if (value === undefined) {
    return fallback;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  throw new Error("Boolean environment values must be true or false");
}
