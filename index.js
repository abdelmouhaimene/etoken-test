const pkcs11js = require("pkcs11js");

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
    // 3) Sign using CKM_RSA_PKCS → EXACTLY what Acrobat does
    // ==========================================================

    console.log("\nSigning via token...");

    const forge = require("node-forge");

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
    // Finished
    // ==========================================================

    pkcs11.C_Logout(session);
    pkcs11.C_CloseSession(session);

} catch (err) {
    console.error("\nERROR:", err);
} finally {
    pkcs11.C_Finalize();
}


