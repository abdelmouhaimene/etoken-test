const pkcs11js = require("pkcs11js");
const crypto = require("crypto");
const forge = require("node-forge");
const PDFDocument = require("pdfkit");
const fs = require("fs");

// ============================================================
// Initialize PKCS#11
// ============================================================

function initializePKCS11() {
    const pkcs11 = new pkcs11js.PKCS11();
    pkcs11.load("C:/Windows/System32/eTPKCS11.dll");
    pkcs11.C_Initialize();
    return pkcs11;
}

// ============================================================
// Get session and login
// ============================================================

function getSessionAndLogin(pkcs11, pin) {
    const slots = pkcs11.C_GetSlotList(true);
    if (slots.length === 0) throw "No token found";
    
    const slot = slots[0];
    const session = pkcs11.C_OpenSession(
        slot,
        pkcs11js.CKF_SERIAL_SESSION | pkcs11js.CKF_RW_SESSION
    );
    
    pkcs11.C_Login(session, pkcs11js.CKU_USER, pin);
    return { session, slot };
}

// ============================================================
// Find private key
// ============================================================

function findPrivateKey(pkcs11, session) {
    pkcs11.C_FindObjectsInit(session, [
        { type: pkcs11js.CKA_CLASS, value: pkcs11js.CKO_PRIVATE_KEY },
        { type: pkcs11js.CKA_SIGN, value: true }
    ]);
    
    const hObjects = pkcs11.C_FindObjects(session, 5);
    pkcs11.C_FindObjectsFinal(session);
    
    if (hObjects.length === 0) throw "No private key found!";
    return hObjects[0];
}

// ============================================================
// Convert SHA-256 hash to DigestInfo
// ============================================================

function toDigestInfoSHA256(hashBuffer) {
    const oid = forge.pki.oids["sha256"];
    
    const digestInfo = forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.SEQUENCE,
        true,
        [
            forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
                forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.OID, false,
                    forge.asn1.oidToDer(oid).getBytes()
                ),
                forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.NULL, false, "")
            ]),
            forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.OCTETSTRING, false,
                hashBuffer.toString("binary")
            )
        ]
    );
    
    return Buffer.from(forge.asn1.toDer(digestInfo).getBytes(), "binary");
}

// ============================================================
// Sign data with PKCS#11
// ============================================================

function signDataWithPKCS11(pkcs11, session, privateKey, dataToSign) {
    const digest = crypto.createHash("sha256").update(dataToSign).digest();
    const digestInfo = toDigestInfoSHA256(digest);
    
    pkcs11.C_SignInit(session, {
        mechanism: pkcs11js.CKM_RSA_PKCS
    }, privateKey);
    
    let signature = Buffer.alloc(256);
    signature = pkcs11.C_Sign(session, digestInfo, signature);
    
    return signature;
}

// ============================================================
// Create signed PDF
// ============================================================

function createSignedPDF(outputPath, signerName = "Document Signer") {
    const pkcs11 = initializePKCS11();
    
    console.log("\n=== PKCS#11 Initialization ===");
    const moduleInfo = pkcs11.C_GetInfo();
    console.log("Module loaded successfully");
    
    console.log("\n=== Login ===");
    const { session, slot } = getSessionAndLogin(pkcs11, "@Multicatering2");
    console.log("Logged in successfully");
    
    console.log("\n=== Find Private Key ===");
    const privateKey = findPrivateKey(pkcs11, session);
    console.log("Private key found:", privateKey);
    
    // ============================================================
    // Create PDF
    // ============================================================
    
    console.log("\n=== Creating PDF ===");
    const doc = new PDFDocument();
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);
    
    doc.fontSize(20).text("Digitally Signed PDF Document", 100, 100);
    doc.fontSize(12).text(`Signed by: ${signerName}`, 100, 140);
    doc.text(`Date: ${new Date().toLocaleString()}`, 100, 160);
    
    doc.fontSize(10).text("This document has been digitally signed using PKCS#11.", 100, 220);
    
    // Add signature metadata
    doc.fontSize(8);
    doc.text("Signature Details:", 100, 280);
    doc.text("Method: RSA-2048 with SHA-256", 100, 295);
    doc.text("Token: eToken", 100, 310);
    
    doc.end();
    
    return new Promise((resolve, reject) => {
        stream.on("finish", () => {
            try {
                console.log("\n=== Signing PDF Content ===");
                
                // Read the PDF that was just created
                const pdfBuffer = fs.readFileSync(outputPath);
                
                // Sign the PDF content
                const signature = signDataWithPKCS11(
                    pkcs11,
                    session,
                    privateKey,
                    pdfBuffer
                );
                
                console.log("Signature created:", signature.toString("hex").substring(0, 50) + "...");
                
                // Store signature metadata
                const signatureMetadata = {
                    signature: signature.toString("hex"),
                    signerName: signerName,
                    timestamp: new Date().toISOString(),
                    method: "RSA-PKCS#1-v1.5",
                    hash: "SHA-256",
                    keyLength: 2048
                };
                
                // Save metadata to separate file
                fs.writeFileSync(
                    outputPath.replace(".pdf", ".sig.json"),
                    JSON.stringify(signatureMetadata, null, 2)
                );
                
                console.log("\n✓ PDF signed successfully!");
                console.log(`  Output: ${outputPath}`);
                console.log(`  Metadata: ${outputPath.replace(".pdf", ".sig.json")}`);
                
                // Cleanup PKCS#11 now that signing is complete
                pkcs11.C_Logout(session);
                pkcs11.C_CloseSession(session);
                pkcs11.C_Finalize();
                
                resolve(signatureMetadata);
            } catch (err) {
                // Cleanup on error
                try {
                    pkcs11.C_Logout(session);
                    pkcs11.C_CloseSession(session);
                    pkcs11.C_Finalize();
                } catch (e) {}
                reject(err);
            }
        });
        
        stream.on("error", (err) => {
            try {
                pkcs11.C_Logout(session);
                pkcs11.C_CloseSession(session);
                pkcs11.C_Finalize();
            } catch (e) {}
            reject(err);
        });
    });
}

// ============================================================
// Main execution
// ============================================================

(async () => {
    try {
        const outputPath = "./signed_document.pdf";
        const metadata = await createSignedPDF(outputPath, "Your Name");
        console.log("\nSignature Data:", metadata);
    } catch (err) {
        console.error("Fatal error:", err);
        process.exit(1);
    }
})();