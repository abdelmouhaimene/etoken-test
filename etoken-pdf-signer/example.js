const fs = require('fs');
const path = require('path');
const { generateAtPdf } = require('./pdfGenerator');

/**
 * Example: Using the eToken PDF signer as a module
 */
async function example() {
    try {
        console.log("Example: Generating and signing PDF with eToken\n");

        // Option 1: Use default settings
        console.log("Option 1: Using default settings...");
        const signedPdf1 = await generateAtPdf();
        fs.writeFileSync('example_default.pdf', signedPdf1);
        console.log("✓ Saved to: example_default.pdf\n");

        // Option 2: Custom PIN
        console.log("Option 2: Using custom PIN...");
        const signedPdf2 = await generateAtPdf("@Multicatering2");
        fs.writeFileSync('example_custom_pin.pdf', signedPdf2);
        console.log("✓ Saved to: example_custom_pin.pdf\n");

        // Option 3: Full customization
        console.log("Option 3: Full customization...");
        const signedPdf3 = await generateAtPdf(
            "@Multicatering2",                      // PIN
            "C:/Windows/System32/eTPKCS11.dll",     // DLL path
            3                                        // Certificate index
        );
        fs.writeFileSync('example_full_custom.pdf', signedPdf3);
        console.log("✓ Saved to: example_full_custom.pdf\n");

        console.log("All examples completed successfully!");

    } catch (err) {
        console.error("Error:", err.message);
        process.exit(1);
    }
}

// Run the example
example();
