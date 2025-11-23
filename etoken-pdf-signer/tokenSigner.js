const pkcs11js = require("pkcs11js");
const forge = require("node-forge");
const crypto = require("crypto");
const { Signer } = require("@signpdf/signpdf");

/**
 * Custom Signer class compatible with @signpdf/signpdf
 * Signs PDF data using eToken via PKCS#11
 */
class ETokenSigner extends Signer {
    constructor(pin, dllPath = "C:/Windows/System32/eTPKCS11.dll", certIndex = 3) {
        super();
        this.pin = pin;
        this.dllPath = dllPath;
        this.certIndex = certIndex;
        this.pkcs11 = null;
        this.session = null;
        this.privateKeyHandle = null;
        this.certificate = null;
        this.certificateDer = null;
    }

    /**
     * Initialize PKCS#11 connection and retrieve certificate
     */
    async initialize() {
        try {
            console.log("Initializing eToken connection...");
            
            this.pkcs11 = new pkcs11js.PKCS11();
            this.pkcs11.load(this.dllPath);
            this.pkcs11.C_Initialize();

            // Get first slot with token
            const slots = this.pkcs11.C_GetSlotList(true);
            if (slots.length === 0) throw new Error("No token found");
            const slot = slots[0];

            // Open session
            this.session = this.pkcs11.C_OpenSession(
                slot,
                pkcs11js.CKF_SERIAL_SESSION | pkcs11js.CKF_RW_SESSION
            );

            // Login
            console.log("Logging into eToken...");
            this.pkcs11.C_Login(this.session, pkcs11js.CKU_USER, this.pin);

            // Find private key
            console.log("Finding private key...");
            this.pkcs11.C_FindObjectsInit(this.session, [
                { type: pkcs11js.CKA_CLASS, value: pkcs11js.CKO_PRIVATE_KEY },
                { type: pkcs11js.CKA_SIGN, value: true }
            ]);

            const privateKeys = this.pkcs11.C_FindObjects(this.session, 5);
            this.pkcs11.C_FindObjectsFinal(this.session);

            if (privateKeys.length === 0) throw new Error("No private key found!");
            this.privateKeyHandle = privateKeys[0];

            // Find certificate
            console.log("Finding certificate...");
            this.pkcs11.C_FindObjectsInit(this.session, [
                { type: pkcs11js.CKA_CLASS, value: pkcs11js.CKO_CERTIFICATE },
                { type: pkcs11js.CKA_CERTIFICATE_TYPE, value: pkcs11js.CKC_X_509 }
            ]);

            const certObjects = this.pkcs11.C_FindObjects(this.session, 10);
            this.pkcs11.C_FindObjectsFinal(this.session);

            if (certObjects.length === 0) {
                throw new Error("No certificate found in token!");
            }

            console.log(`Found ${certObjects.length} certificate(s)`);
            const certIndexToUse = Math.min(this.certIndex, certObjects.length - 1);
            console.log(`Using certificate at index ${certIndexToUse}`);

            const certHandle = certObjects[certIndexToUse];

            // Get certificate data
            const attributes = this.pkcs11.C_GetAttributeValue(this.session, certHandle, [
                { type: pkcs11js.CKA_VALUE }
            ]);

            this.certificateDer = attributes[0].value;

            // Parse certificate with forge
            const certDer = forge.util.createBuffer(this.certificateDer.toString('binary'));
            this.certificate = forge.pki.certificateFromAsn1(forge.asn1.fromDer(certDer));

            console.log("Certificate subject:", this.certificate.subject.attributes.map(attr => `${attr.name}=${attr.value}`).join(', '));
            console.log("eToken initialized successfully!");

            return this;
        } catch (err) {
            this.cleanup();
            throw err;
        }
    }

    /**
     * Get certificate in DER format (required by @signpdf)
     */
    getCertificate() {
        if (!this.certificateDer) {
            throw new Error("Certificate not loaded. Call initialize() first.");
        }
        return this.certificateDer;
    }

    /**
     * Sign data using eToken (required by @signpdf)
     * @param {Buffer} data - Data to sign (usually PDF hash)
     * @returns {Buffer} - PKCS#7 signature with certificate
     */
    sign(data) {
        try {
            console.log(`Signing data with eToken (${data.length} bytes)...`);

            // Compute SHA-256 hash
            const digest = crypto.createHash("sha256").update(data).digest();

            // Create DigestInfo structure for RSA PKCS#1 v1.5
            const digestInfo = this._toDigestInfoSHA256(digest);

            // Sign using PKCS#11
            this.pkcs11.C_SignInit(this.session, {
                mechanism: pkcs11js.CKM_RSA_PKCS
            }, this.privateKeyHandle);

            let rawSignature = Buffer.alloc(256); // RSA 2048 = 256 bytes
            rawSignature = this.pkcs11.C_Sign(this.session, digestInfo, rawSignature);

            console.log(`Raw signature created (${rawSignature.length} bytes)`);

            // Create PKCS#7 signature structure with certificate
            const pkcs7Signature = this._createPKCS7Signature(data, rawSignature);
            
            console.log(`PKCS#7 signature created (${pkcs7Signature.length} bytes)`);
            return pkcs7Signature;
        } catch (err) {
            console.error("Error during signing:", err);
            throw err;
        }
    }

    /**
     * Convert SHA-256 hash to DigestInfo structure
     * @private
     */
    _toDigestInfoSHA256(hashBuffer) {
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

    /**
     * Create PKCS#7 signature structure with certificate
     * @private
     */
    _createPKCS7Signature(data, rawSignature) {
        // Compute SHA-256 hash of the data
        const md = forge.md.sha256.create();
        md.update(data.toString('binary'));
        const messageDigest = md.digest().getBytes();

        // Build authenticated attributes
        const authenticatedAttributes = [
            {
                type: forge.pki.oids.contentType,
                value: forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.OID,
                    false,
                    forge.asn1.oidToDer(forge.pki.oids.data).getBytes()
                )
            },
            {
                type: forge.pki.oids.messageDigest,
                value: forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.OCTETSTRING,
                    false,
                    messageDigest
                )
            },
            {
                type: forge.pki.oids.signingTime,
                value: forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.UTCTIME,
                    false,
                    forge.asn1.dateToUtcTime(new Date())
                )
            }
        ];

        // Convert authenticated attributes to ASN.1 SET
        const authenticatedAttributesAsn1 = forge.asn1.create(
            forge.asn1.Class.CONTEXT_SPECIFIC,
            0,
            true,
            authenticatedAttributes.map(attr => {
                return forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SEQUENCE,
                    true,
                    [
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.OID,
                            false,
                            forge.asn1.oidToDer(attr.type).getBytes()
                        ),
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.SET,
                            true,
                            [attr.value]
                        )
                    ]
                );
            })
        );

        // Compute hash of authenticated attributes for signing
        const attrsForSigning = forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.SET,
            true,
            authenticatedAttributesAsn1.value
        );
        const attrsBytes = forge.asn1.toDer(attrsForSigning).getBytes();
        const attrsDigest = crypto.createHash('sha256').update(Buffer.from(attrsBytes, 'binary')).digest();
        
        // Sign the authenticated attributes with the token
        const attrsDigestInfo = this._toDigestInfoSHA256(attrsDigest);
        
        this.pkcs11.C_SignInit(this.session, {
            mechanism: pkcs11js.CKM_RSA_PKCS
        }, this.privateKeyHandle);
        
        let signature = Buffer.alloc(256);
        signature = this.pkcs11.C_Sign(this.session, attrsDigestInfo, signature);

        // Build SignerInfo
        const signerInfo = forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.SEQUENCE,
            true,
            [
                // version
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.INTEGER,
                    false,
                    forge.asn1.integerToDer(1).getBytes()
                ),
                // issuerAndSerialNumber
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SEQUENCE,
                    true,
                    [
                        forge.pki.distinguishedNameToAsn1(this.certificate.issuer),
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.INTEGER,
                            false,
                            forge.util.hexToBytes(this.certificate.serialNumber)
                        )
                    ]
                ),
                // digestAlgorithm
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SEQUENCE,
                    true,
                    [
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.OID,
                            false,
                            forge.asn1.oidToDer(forge.pki.oids.sha256).getBytes()
                        ),
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.NULL,
                            false,
                            ''
                        )
                    ]
                ),
                // authenticatedAttributes
                authenticatedAttributesAsn1,
                // digestEncryptionAlgorithm
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SEQUENCE,
                    true,
                    [
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.OID,
                            false,
                            forge.asn1.oidToDer(forge.pki.oids.rsaEncryption).getBytes()
                        ),
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.NULL,
                            false,
                            ''
                        )
                    ]
                ),
                // encryptedDigest (signature)
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.OCTETSTRING,
                    false,
                    signature.toString('binary')
                )
            ]
        );

        // Build SignedData
        const signedData = forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.SEQUENCE,
            true,
            [
                // version
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.INTEGER,
                    false,
                    forge.asn1.integerToDer(1).getBytes()
                ),
                // digestAlgorithms
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SET,
                    true,
                    [
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.SEQUENCE,
                            true,
                            [
                                forge.asn1.create(
                                    forge.asn1.Class.UNIVERSAL,
                                    forge.asn1.Type.OID,
                                    false,
                                    forge.asn1.oidToDer(forge.pki.oids.sha256).getBytes()
                                ),
                                forge.asn1.create(
                                    forge.asn1.Class.UNIVERSAL,
                                    forge.asn1.Type.NULL,
                                    false,
                                    ''
                                )
                            ]
                        )
                    ]
                ),
                // contentInfo
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SEQUENCE,
                    true,
                    [
                        forge.asn1.create(
                            forge.asn1.Class.UNIVERSAL,
                            forge.asn1.Type.OID,
                            false,
                            forge.asn1.oidToDer(forge.pki.oids.data).getBytes()
                        )
                    ]
                ),
                // certificates
                forge.asn1.create(
                    forge.asn1.Class.CONTEXT_SPECIFIC,
                    0,
                    true,
                    [forge.pki.certificateToAsn1(this.certificate)]
                ),
                // signerInfos
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.SET,
                    true,
                    [signerInfo]
                )
            ]
        );

        // Wrap in ContentInfo
        const contentInfo = forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.SEQUENCE,
            true,
            [
                forge.asn1.create(
                    forge.asn1.Class.UNIVERSAL,
                    forge.asn1.Type.OID,
                    false,
                    forge.asn1.oidToDer(forge.pki.oids.signedData).getBytes()
                ),
                forge.asn1.create(
                    forge.asn1.Class.CONTEXT_SPECIFIC,
                    0,
                    true,
                    [signedData]
                )
            ]
        );

        // Convert to DER
        const derBuffer = forge.asn1.toDer(contentInfo).getBytes();
        return Buffer.from(derBuffer, 'binary');
    }

    /**
     * Cleanup PKCS#11 resources
     */
    cleanup() {
        try {
            if (this.session && this.pkcs11) {
                this.pkcs11.C_Logout(this.session);
                this.pkcs11.C_CloseSession(this.session);
            }
            if (this.pkcs11) {
                this.pkcs11.C_Finalize();
            }
        } catch (err) {
            console.error("Error during cleanup:", err);
        }
    }
}

module.exports = { ETokenSigner };
