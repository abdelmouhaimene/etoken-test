const fs = require('fs');
const forge = require('node-forge');

/**
 * Simple verification script to check if PDF has a signature
 * Note: This is a basic check. Full PDF signature verification requires
 * parsing the PDF structure and validating the PKCS#7 signature.
 */
function verifyPdfSignature(pdfPath) {
    console.log(`\n=== Verifying PDF Signature ===`);
    console.log(`File: ${pdfPath}\n`);

    const pdfBuffer = fs.readFileSync(pdfPath);
    const pdfContent = pdfBuffer.toString('latin1');

    // Check for signature dictionary
    const hasSigDict = pdfContent.includes('/Type /Sig');
    console.log(`✓ Signature dictionary found: ${hasSigDict ? 'YES' : 'NO'}`);

    // Check for ByteRange
    const byteRangeMatch = pdfContent.match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/);
    if (byteRangeMatch) {
        console.log(`✓ ByteRange found: [${byteRangeMatch[1]}, ${byteRangeMatch[2]}, ${byteRangeMatch[3]}, ${byteRangeMatch[4]}]`);
    } else {
        console.log(`✗ ByteRange not found`);
    }

    // Check for Contents (signature data)
    const contentsMatch = pdfContent.match(/\/Contents\s*<([0-9a-fA-F]+)>/);
    if (contentsMatch) {
        const signatureHex = contentsMatch[1];
        console.log(`✓ Signature data found: ${signatureHex.length} hex characters (${signatureHex.length / 2} bytes)`);
        
        // Try to parse PKCS#7 signature
        try {
            const signatureBytes = Buffer.from(signatureHex, 'hex');
            const p7Asn1 = forge.asn1.fromDer(signatureBytes.toString('binary'));
            const p7 = forge.pkcs7.messageFromAsn1(p7Asn1);
            
            console.log(`✓ PKCS#7 signature parsed successfully`);
            
            if (p7.certificates && p7.certificates.length > 0) {
                const cert = p7.certificates[0];
                console.log(`\n=== Certificate Information ===`);
                console.log(`Subject: ${cert.subject.attributes.map(a => `${a.name}=${a.value}`).join(', ')}`);
                console.log(`Issuer: ${cert.issuer.attributes.map(a => `${a.name}=${a.value}`).join(', ')}`);
                console.log(`Serial: ${cert.serialNumber}`);
                console.log(`Valid from: ${cert.validity.notBefore}`);
                console.log(`Valid to: ${cert.validity.notAfter}`);
            }
            
            if (p7.rawCapture && p7.rawCapture.signature) {
                console.log(`\n✓ Signature value present (${p7.rawCapture.signature.length} bytes)`);
            }
            
        } catch (err) {
            console.log(`✗ Could not parse PKCS#7 signature: ${err.message}`);
        }
    } else {
        console.log(`✗ Signature data not found`);
    }

    // Check for signature metadata
    const reasonMatch = pdfContent.match(/\/Reason\s*\(([^)]+)\)/);
    if (reasonMatch) {
        console.log(`\n=== Signature Metadata ===`);
        console.log(`Reason: ${reasonMatch[1]}`);
    }

    const nameMatch = pdfContent.match(/\/Name\s*\(([^)]+)\)/);
    if (nameMatch) {
        console.log(`Name: ${nameMatch[1]}`);
    }

    const locationMatch = pdfContent.match(/\/Location\s*\(([^)]+)\)/);
    if (locationMatch) {
        console.log(`Location: ${locationMatch[1]}`);
    }

    const contactMatch = pdfContent.match(/\/ContactInfo\s*\(([^)]+)\)/);
    if (contactMatch) {
        console.log(`Contact: ${contactMatch[1]}`);
    }

    console.log(`\n=== Summary ===`);
    if (hasSigDict && byteRangeMatch && contentsMatch) {
        console.log(`✓ PDF appears to be digitally signed`);
        console.log(`\nNote: This is a basic check. For full validation, open the PDF in Adobe Acrobat Reader.`);
    } else {
        console.log(`✗ PDF does not appear to be properly signed`);
    }
}

// Main execution
const pdfPath = process.argv[2] || './attestation_signed.pdf';

if (!fs.existsSync(pdfPath)) {
    console.error(`Error: File not found: ${pdfPath}`);
    console.log(`\nUsage: node verify.js [path-to-pdf]`);
    process.exit(1);
}

verifyPdfSignature(pdfPath);
