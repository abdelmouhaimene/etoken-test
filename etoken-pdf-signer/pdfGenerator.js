const PDFDocument = require('pdfkit');
const pdfkitAddPlaceholder = require('@signpdf/placeholder-pdfkit010').pdfkitAddPlaceholder;
const signpdf = require('@signpdf/signpdf').default;
const { ETokenSigner } = require('./tokenSigner');

/**
 * Generate and sign an "Attestation de Travail" PDF using eToken
 * @param {string} pin - eToken PIN
 * @param {string} dllPath - Path to PKCS#11 DLL (optional)
 * @param {number} certIndex - Certificate index in token (optional)
 * @returns {Promise<Buffer>} - Signed PDF buffer
 */
const generateAtPdf = async (pin = "@Multicatering2", dllPath = "C:/Windows/System32/eTPKCS11.dll", certIndex = 3) => {
    let signer = null;

    try {
        console.log("\n=== Starting PDF Generation and Signing ===");

        // Create PDF document
        const currentDate = new Date();
        const doc = new PDFDocument({
            size: 'A4',
            layout: 'portrait',
            bufferPages: true,
        });

        const pdfChunks = [];
        doc.on('data', (data) => pdfChunks.push(data));
        const pdfBufferPromise = new Promise((resolve) => {
            doc.on('end', () => resolve(Buffer.concat(pdfChunks)));
        });

        doc.info.CreationDate = currentDate;

        // Add content
        doc.fontSize(12)
            .text("DIRECTION DES RESSOURCES HUMAINES", 20)
            .text(`HMD le ${new Intl.DateTimeFormat('en-GB').format(currentDate)}`);

        const borderedText = "ATTESTATION DE TRAVAIL";
        const textWidth = doc.widthOfString(borderedText);
        const textHeight = doc.heightOfString(borderedText);
        const rectX = (doc.page.width - textWidth - 40) / 2;
        const rectY = doc.y;
        doc.rect(rectX, rectY - 5, textWidth + 40, textHeight + 10).stroke();
        doc.text(borderedText, rectX + 15, rectY);
        doc.moveDown(2);

        doc.fontSize(12)
            .text("     Nous soussignées, société de Prestation en Full Catering (SARL MULTICATERING ALGERIA), sise Zone Industrielle, CP 026 Poste Amirouche, Hassi Messaoud 30500, Wilaya de Ouargla - Algérie, attestons par la présente, que :", 20)
            .moveDown(2);

        // Add signature placeholder
        console.log("Adding signature placeholder...");
        const refs = pdfkitAddPlaceholder({
            pdf: doc,
            reason: 'Certification numérique',
            contactInfo: 'secretariat@multicatering.dz',
            name: 'SARL MULTICATERING ALGERIA',
            location: 'Algérie',
        });

        Object.values(refs).forEach((stream) => stream.end());
        doc.end();

        const pdfWithPlaceholder = await pdfBufferPromise;
        console.log("PDF with placeholder created successfully");

        // Initialize eToken signer
        console.log("\n=== Initializing eToken Signer ===");
        signer = new ETokenSigner(pin, dllPath, certIndex);
        await signer.initialize();

        // Sign the PDF
        console.log("\n=== Signing PDF ===");
        const signedPdf = await signpdf.sign(pdfWithPlaceholder, signer);

        console.log("✓ PDF signed successfully with eToken!");
        return signedPdf;

    } catch (err) {
        console.error("Error generating/signing PDF:", err);
        throw err;
    } finally {
        // Cleanup eToken connection
        if (signer) {
            console.log("\nCleaning up eToken connection...");
            signer.cleanup();
        }
    }
};

module.exports = {
    generateAtPdf,
};
