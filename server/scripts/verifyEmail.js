require("dotenv").config({ quiet: true });

const { emailFailureDetails, verifyBrevoSender } = require("../src/services/mailService");

verifyBrevoSender()
  .then(() => console.info(JSON.stringify({ event: "brevo_sender_verification_succeeded" })))
  .catch((error) => {
    console.error(JSON.stringify({ event: "brevo_sender_verification_failed", ...emailFailureDetails(error) }));
    process.exitCode = 1;
  });
