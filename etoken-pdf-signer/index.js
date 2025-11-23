const fs = require('fs');
const path = require('path');
const { generateAtPdf } = require('./pdfGenerator');

/**
 * Main entry point - Generate and sign PDF with eToken
 */
async function main() {
    try {
        console.log("╔════════════════════════════════════════════════════════╗");
        console.log("║   eToken PDF Signer - Attestation de Travail          ║");
        console.log("╚════════════════════════════════════════════════════════╝");

        // Configuration
        const PIN = "@Multicatering2";
        const DLL_PATH = "C:/Windows/System32/eTPKCS11.dll";
        const CERT_INDEX = 3; // Use certificate at index 3
        const OUTPUT_FILE = path.join(__dirname, 'attestation_signed.pdf');

        // Generate and sign PDF
        const signedPdf = await generateAtPdf(PIN, DLL_PATH, CERT_INDEX);

        // Save to file
        fs.writeFileSync(OUTPUT_FILE, signedPdf);

        console.log("\n╔════════════════════════════════════════════════════════╗");
        console.log("║                    SUCCESS!                            ║");
        console.log("╚════════════════════════════════════════════════════════╝");
        console.log(`\nSigned PDF saved to: ${OUTPUT_FILE}`);
        console.log(`File size: ${(signedPdf.length / 1024).toFixed(2)} KB`);

    } catch (err) {
        console.error("\n╔════════════════════════════════════════════════════════╗");
        console.error("║                     ERROR!                             ║");
        console.error("╚════════════════════════════════════════════════════════╝");
        console.error("\nError details:", err.message);
        console.error("\nStack trace:", err.stack);
        process.exit(1);
    }
}

// Run the main function
main();
