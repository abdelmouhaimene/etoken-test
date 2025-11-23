const pkcs11js = require("pkcs11js");
const forge = require("node-forge");


const pkcs11 = new pkcs11js.PKCS11();
pkcs11.load("C:/Windows/System32/eTPKCS11.dll");

pkcs11.C_Initialize();

try {
    console.log("\n=== Load Module Info ===");
    const module_info = pkcs11.C_GetInfo();
    console.log("Module:", module_info);

    // Get first slot that has a token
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
    console.log("\nLogging in...");
    pkcs11.C_Login(session, pkcs11js.CKU_USER, "@Multicatering2");

    console.log("Logged in successfully.");

    // ==========================================================
    // 1) Find the existing private key inside the token
    // ==========================================================

    console.log("\nSearching for private key...");
   pkcs11.C_FindObjectsInit(session, [
    { type: pkcs11js.CKA_CLASS, value: pkcs11js.CKO_PRIVATE_KEY },
    { type: pkcs11js.CKA_SIGN, value: true }
]);

    const hObjects = pkcs11.C_FindObjects(session, 5);
    pkcs11.C_FindObjectsFinal(session);

    if (hObjects.length === 0) throw "No private key found!";
    const privateKey = hObjects[0];

    console.log("Private key handle:", privateKey);

    // ==========================================================
    // 2) Compute SHA-256 hash (this is what Adobe signs)
    // ==========================================================

    const crypto = require("crypto");
    const dataToSign = Buffer.from("Hello PDF Signature");
    const digest = crypto.createHash("sha256").update(dataToSign).digest();

    console.log("\nSHA-256 digest:", digest.toString("hex"));

    // ==========================================================
    // Get Certificat informations
    // ==========================================================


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
        const certIndexToUse = Math.min(3, certObjects.length - 1);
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
    
        // Convert to forge certificate for inspection
        const certDer = forge.util.createBuffer(certBuffer.toString('binary'));
        const certificate = forge.pki.certificateFromAsn1(forge.asn1.fromDer(certDer));
        
        console.log("Certificate subject:", certificate.subject.attributes.map(attr => `${attr.name}=${attr.value}`).join(', '));
        console.log("Certificate issuer:", certificate.issuer.attributes.map(attr => `${attr.name}=${attr.value}`).join(', '));
        console.log("Certificate serial:", certificate.serialNumber);
        console.log("Valid from:", certificate.validity.notBefore);
        console.log("Valid to:", certificate.validity.notAfter);
    // ==========================================================
    // 3) Sign using CKM_RSA_PKCS → EXACTLY what Acrobat does
    // ==========================================================

    console.log("\nSigning via token...");

function toDigestInfoSHA256(hashBuffer) {
    const oid = forge.pki.oids["sha256"];

    const digestInfo = forge.asn1.create(
        forge.asn1.Class.UNIVERSAL, 
        forge.asn1.Type.SEQUENCE, 
        true,
        [
            // AlgorithmIdentifier
            forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
                forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.OID, false,
                    forge.asn1.oidToDer(oid).getBytes()
                ),
                forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.NULL, false, "")
            ]),
            // Digest
            forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.OCTETSTRING, false,
                hashBuffer.toString("binary")
            )
        ]
    );

    return Buffer.from(forge.asn1.toDer(digestInfo).getBytes(), "binary");
}
    const digestInfo = toDigestInfoSHA256(digest);

console.log("\nSigning via token...");

pkcs11.C_SignInit(session, {
    mechanism: pkcs11js.CKM_RSA_PKCS
}, privateKey);

// RSA 2048 = 256 bytes signature
let signature = Buffer.alloc(256);

signature = pkcs11.C_Sign(session, digestInfo, signature);

console.log("Signature (" + signature.length + " bytes):");
console.log(signature.toString("hex"));

    // ==========================================================
    // 4) Verify signature using public key from certificate
    // ==========================================================

    console.log("\n=== Verifying Signature ===");
    
    // Find the public key associated with the certificate
    pkcs11.C_FindObjectsInit(session, [
        { type: pkcs11js.CKA_CLASS, value: pkcs11js.CKO_PUBLIC_KEY },
        { type: pkcs11js.CKA_VERIFY, value: true }
    ]);
    
    const publicKeyObjects = pkcs11.C_FindObjects(session, 10);
    pkcs11.C_FindObjectsFinal(session);
    
    if (publicKeyObjects.length === 0) {
        console.log("No public key found in token. Verifying with certificate's public key...");
        
        // Extract public key from certificate using forge
        const publicKey = certificate.publicKey;
        
        // Verify using forge library
        try {
            const verified = publicKey.verify(digest, signature);
            if (verified) {
                console.log("✓ Signature verified successfully with certificate public key!");
            } else {
                console.log("✗ Signature verification FAILED with certificate public key");
            }
        } catch (err) {
            console.log("✗ Error verifying signature:", err);
        }
    } else {
        // Use public key from token
        console.log(`Found ${publicKeyObjects.length} public key(s) in token`);
        const publicKeyHandle = publicKeyObjects[0];
        
        // Verify using C_VerifyInit and C_Verify
        try {
            pkcs11.C_VerifyInit(session, {
                mechanism: pkcs11js.CKM_RSA_PKCS
            }, publicKeyHandle);
            
            // C_Verify returns true if signature is valid, false otherwise
            const isValid = pkcs11.C_Verify(session, digestInfo, signature);
            
            if (isValid) {
                console.log("✓ Signature verified successfully with token public key!");
            } else {
                console.log("✗ Signature verification FAILED with token public key");
            }
        } catch (err) {
            console.log("✗ Error verifying signature via PKCS#11:", err);
            console.log("Falling back to certificate public key verification...");
            
            // Fallback: verify with certificate's public key
            try {
                const publicKey = certificate.publicKey;
                const verified = publicKey.verify(digest, signature);
                if (verified) {
                    console.log("✓ Signature verified successfully with certificate public key!");
                } else {
                    console.log("✗ Signature verification FAILED with certificate public key");
                }
            } catch (fallbackErr) {
                console.log("✗ Fallback verification also failed:", fallbackErr);
            }
        }
    }

    // ==========================================================
    // Finished
    // ==========================================================

    pkcs11.C_Logout(session);
    pkcs11.C_CloseSession(session);

} catch (err) {
    console.error("\nERROR:", err);
} finally {
    pkcs11.C_Finalize();
}
