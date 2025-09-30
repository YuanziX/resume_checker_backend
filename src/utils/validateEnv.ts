export const validateEnvironment = (): void => {
  const requiredEnvVars = ["GEMINI_API_KEY"];

  const missingEnvVars = requiredEnvVars.filter(
    (varName) => !process.env[varName]
  );

  if (missingEnvVars.length > 0) {
    console.error("❌ Missing required environment variables:");
    missingEnvVars.forEach((varName) => {
      console.error(`   - ${varName}`);
    });
    console.error(
      "Please check your .env file and ensure all required variables are set."
    );
    process.exit(1);
  }

  console.log("✅ Environment variables validated successfully");
};
