const pkcs11js = require("pkcs11js");
const forge = require("node-forge");
const fs = require("fs");

// Function to extract certificate from token
function extractCertificate(pkcs11, session, certIndex = 3) {
    console.log("\nSearching for certificate in token...");
    
    // Find certificate objects
    pkcs11.C_FindObjectsInit(session, [
        { type: pkcs11js.CKA_CLASS, value: pkcs11js.CKO_CERTIFICATE },
        { type: pkcs11js.CKA_CERTIFICATE_TYPE, value: pkcs11js.CKC_X_509 }
    ]);

    const certObjects = pkcs11.C_FindObjects(session, 10);
    pkcs11.C_FindObjectsFinal(session);

    if (certObjects.length === 0) {
        throw "No certificate found in token!";
    }

    console.log(`Found ${certObjects.length} certificate(s)`);

    // Use the specified certificate index (certObjects[3] as you mentioned)
    const certIndexToUse = Math.min(certIndex, certObjects.length - 1);
    console.log(`Using certificate at index ${certIndexToUse}`);
    
    const certHandle = certObjects[certIndexToUse];
    
    // Get certificate attributes
    const attributes = pkcs11.C_GetAttributeValue(session, certHandle, [
        { type: pkcs11js.CKA_VALUE }, // The actual certificate data
        { type: pkcs11js.CKA_LABEL }, // Certificate label
        { type: pkcs11js.CKA_ID }     // Certificate ID
    ]);

    const certBuffer = attributes[0].value;
    const certLabel = attributes[1].value ? attributes[1].value.toString() : 'Unknown';
    
    console.log("Certificate label:", certLabel);
    console.log("Certificate size:", certBuffer.length, "bytes");

    try {
        // Convert to forge certificate for inspection
        const certDer = forge.util.createBuffer(certBuffer.toString('binary'));
        const certificate = forge.pki.certificateFromAsn1(forge.asn1.fromDer(certDer));
        
        console.log("Certificate subject:", certificate.subject.attributes.map(attr => `${attr.name}=${attr.value}`).join(', '));
        console.log("Certificate issuer:", certificate.issuer.attributes.map(attr => `${attr.name}=${attr.value}`).join(', '));
        console.log("Certificate serial:", certificate.serialNumber);
        console.log("Valid from:", certificate.validity.notBefore);
        console.log("Valid to:", certificate.validity.notAfter);

        return {
            handle: certHandle,
            buffer: certBuffer,
            certificate: certificate,
            asn1: forge.asn1.fromDer(certDer) // Store the ASN.1 structure directly
        };
    } catch (err) {
        console.log("Could not parse certificate with forge, using raw DER:", err.message);
        return {
            handle: certHandle,
            buffer: certBuffer,
            certificate: null,
            asn1: null
        };
    }
}

// Main execution
const pkcs11 = new pkcs11js.PKCS11();
pkcs11.load("C:/Windows/System32/eTPKCS11.dll");

pkcs11.C_Initialize();

try {
    console.log("\n=== PKCS#11 Module Info ===");
    const module_info = pkcs11.C_GetInfo();
    console.log("Module:", module_info);

    // Get available slots with tokens
    const slots = pkcs11.C_GetSlotList(true);
    if (slots.length === 0) throw "No token found";
    const slot = slots[0];

    console.log("\n=== Token Info ===");
    console.log(pkcs11.C_GetTokenInfo(slot));

    // Open session
    const session = pkcs11.C_OpenSession(
        slot,
        pkcs11js.CKF_SERIAL_SESSION | pkcs11js.CKF_RW_SESSION
    );

    // Login
    console.log("\nLogging in with PIN...");
    pkcs11.C_Login(session, pkcs11js.CKU_USER, "@Multicatering2");
    console.log("✓ Login successful");

    // Extract and display certificate information
    console.log("\n=== Extracting Certificate Information ===");
    const certificate = extractCertificate(pkcs11, session, 3);
    
    // Save certificate to file
    fs.writeFileSync('certificate.der', certificate.buffer);
    console.log("\n✓ Certificate extracted successfully!");
    console.log("Certificate data saved as 'certificate.der'");

    // Logout and cleanup
    console.log("\nClosing session...");
    pkcs11.C_Logout(session);
    pkcs11.C_CloseSession(session);
    console.log("✓ Session closed");

} catch (err) {
    console.error("\n✗ ERROR:", err);
} finally {
    pkcs11.C_Finalize();
    console.log("\n✓ PKCS#11 finalized");
}