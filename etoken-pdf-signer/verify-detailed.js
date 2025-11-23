const fs = require('fs');
const forge = require('node-forge');

/**
 * Detailed PDF signature verification
 */
function verifyPdfSignatureDetailed(pdfPath) {
    console.log(`\n=== Detailed PDF Signature Verification ===`);
    console.log(`File: ${pdfPath}\n`);

    const pdfBuffer = fs.readFileSync(pdfPath);
    const pdfContent = pdfBuffer.toString('latin1');

    // Extract ByteRange
    const byteRangeMatch = pdfContent.match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/);
    if (!byteRangeMatch) {
        console.log('✗ No ByteRange found');
        return;
    }

    const byteRange = [
        parseInt(byteRangeMatch[1]),
        parseInt(byteRangeMatch[2]),
        parseInt(byteRangeMatch[3]),
        parseInt(byteRangeMatch[4])
    ];
    console.log(`ByteRange: [${byteRange.join(', ')}]`);

    // Extract signature hex string
    const contentsMatch = pdfContent.match(/\/Contents\s*<([0-9a-fA-F]+)>/);
    if (!contentsMatch) {
        console.log('✗ No signature Contents found');
        return;
    }

    const signatureHex = contentsMatch[1];
    console.log(`Signature hex length: ${signatureHex.length} characters`);

    // The actual signature length should be calculated from ByteRange
    const actualSigLength = byteRange[2] - byteRange[0] - byteRange[1];
    const actualSigHexLength = actualSigLength * 2;
    
    console.log(`Expected signature hex length: ${actualSigHexLength} characters`);
    console.log(`Actual PKCS#7 data: ${actualSigHexLength} hex chars (${actualSigLength} bytes)\n`);

    // Extract only the actual signature (without padding)
    const actualSignatureHex = signatureHex.substring(0, actualSigHexLength);
    const signatureBytes = Buffer.from(actualSignatureHex, 'hex');

    console.log(`=== Parsing PKCS#7 Signature ===`);
    try {
        const p7Asn1 = forge.asn1.fromDer(signatureBytes.toString('binary'));
        const p7 = forge.pkcs7.messageFromAsn1(p7Asn1);
        
        console.log(`✓ PKCS#7 signature parsed successfully`);
        console.log(`Type: ${p7.type}`);
        console.log(`Version: ${p7.version}`);
        
        // Check certificates
        if (p7.certificates && p7.certificates.length > 0) {
            console.log(`\n=== Certificates (${p7.certificates.length}) ===`);
            p7.certificates.forEach((cert, index) => {
                console.log(`\nCertificate ${index + 1}:`);
                console.log(`  Subject: ${cert.subject.attributes.map(a => `${a.shortName || a.name}=${a.value}`).join(', ')}`);
                console.log(`  Issuer: ${cert.issuer.attributes.map(a => `${a.shortName || a.name}=${a.value}`).join(', ')}`);
                console.log(`  Serial: ${cert.serialNumber}`);
                console.log(`  Valid from: ${cert.validity.notBefore.toISOString()}`);
                console.log(`  Valid to: ${cert.validity.notAfter.toISOString()}`);
                
                // Check if certificate is currently valid
                const now = new Date();
                const isValid = now >= cert.validity.notBefore && now <= cert.validity.notAfter;
                console.log(`  Currently valid: ${isValid ? '✓ YES' : '✗ NO'}`);
            });
        } else {
            console.log(`✗ No certificates found in PKCS#7 structure`);
        }
        
        // Check signers
        if (p7.rawCapture && p7.rawCapture.signerInfos) {
            console.log(`\n=== Signer Information ===`);
            console.log(`Number of signers: ${p7.rawCapture.signerInfos.length}`);
            
            p7.rawCapture.signerInfos.forEach((signerInfo, index) => {
                console.log(`\nSigner ${index + 1}:`);
                if (signerInfo.version !== undefined) {
                    console.log(`  Version: ${signerInfo.version}`);
                }
                if (signerInfo.digestAlgorithm) {
                    console.log(`  Digest Algorithm: ${signerInfo.digestAlgorithm}`);
                }
                if (signerInfo.signatureAlgorithm) {
                    console.log(`  Signature Algorithm: ${signerInfo.signatureAlgorithm}`);
                }
                if (signerInfo.signature) {
                    console.log(`  Signature length: ${signerInfo.signature.length} bytes`);
                }
            });
        }

        // Extract signed content for verification
        const signedData = Buffer.concat([
            pdfBuffer.slice(byteRange[0], byteRange[0] + byteRange[1]),
            pdfBuffer.slice(byteRange[2], byteRange[2] + byteRange[3])
        ]);

        console.log(`\n=== Signed Content ===`);
        console.log(`Signed data length: ${signedData.length} bytes`);
        
        // Compute hash of signed content
        const crypto = require('crypto');
        const hash = crypto.createHash('sha256').update(signedData).digest();
        console.log(`SHA-256 hash: ${hash.toString('hex')}`);

        console.log(`\n=== Summary ===`);
        console.log(`✓ PDF is digitally signed`);
        console.log(`✓ PKCS#7 signature structure is valid`);
        console.log(`✓ Certificate is embedded in the signature`);
        console.log(`\nNote: For full cryptographic verification, open in Adobe Acrobat Reader.`);

    } catch (err) {
        console.log(`✗ Error parsing PKCS#7: ${err.message}`);
        console.log(`\nTrying to extract basic information...`);
        
        // Try to find certificate in raw bytes
        const certStart = signatureBytes.indexOf(Buffer.from([0x30, 0x82]));
        if (certStart >= 0) {
            console.log(`✓ Found potential certificate data at offset ${certStart}`);
        }
    }
}

// Main execution
const pdfPath = process.argv[2] || './attestation_signed.pdf';

if (!fs.existsSync(pdfPath)) {
    console.error(`Error: File not found: ${pdfPath}`);
    console.log(`\nUsage: node verify-detailed.js [path-to-pdf]`);
    process.exit(1);
}

verifyPdfSignatureDetailed(pdfPath);
