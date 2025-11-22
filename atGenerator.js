const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');
const pdfkitAddPlaceholder = require('@signpdf/placeholder-pdfkit010').pdfkitAddPlaceholder;
const signpdf = require('@signpdf/signpdf').default;
const { P12Signer } = require('@signpdf/signer-p12');

const generateAtPdf = async () => {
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


    doc.fontSize(12)
        .text("DIRECTION DES RESSOUCES HUMAINS", 20)
        .text(`HMD le ${new Intl.DateTimeFormat('en-GB').format(currentDate)}`)
        .moveDown()
        .text(`Mat:077777}`)
        .moveDown();

    const borderedText = "ATTESTATION DE TRAVAIL";
    const textWidth = doc.widthOfString(borderedText);
    const textHeight = doc.heightOfString(borderedText);
    const rectX = (doc.page.width - textWidth - 40) / 2;
    const rectY = doc.y;
    doc.rect(rectX, rectY - 5, textWidth + 40, textHeight + 10).stroke();
    doc.text(borderedText, rectX + 15, rectY);
    doc.moveDown(2);

    doc.fontSize(12)
        .text("     Nous soussignées, société de Prestatiopn en Fulle Catering (SARL MULTICATERING ALGERIA) ,sise Zone Indeustrielle, CP 026 Poste Amirouche, Hassi Messoud 30500, Wilaya de Ouargla - Algerie, attestons par la présente, que :", 20)
        .moveDown(2)

    const refs = pdfkitAddPlaceholder({
        pdf: doc,
        reason: 'Certification numérique',
        contactInfo: 'signpdf@example.com',
        name: 'Service RH',
        location: 'Algérie',
    });

    Object.values(refs).forEach((stream) => stream.end());

    doc.end();

    const pdfWithPlaceholder = await pdfBufferPromise;

    const certificatePath = path.join(__dirname, './certificate/certificate.p12');
    const p12Buffer = fs.readFileSync(certificatePath);
    const signer = new P12Signer(p12Buffer, { passphrase: '01020304' });

    const signedPdf = await signpdf.sign(pdfWithPlaceholder, signer);

    return signedPdf;
};

module.exports = {
    generateAtPdf,
};
