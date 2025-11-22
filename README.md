# PDF Signing with eToken

Simple and clean PDF signing using a SafeNet eToken (PKCS#11) hardware security module.

## Project Structure

```
├── index.js                    # Main entry point
├── package.json               # Dependencies
├── pdf/
│   ├── createPdf.js          # Creates unsigned PDF
│   ├── addPlaceholder.js      # Adds signature placeholder and xref
│   └── finalizePdf.js         # Finalizes with signature
└── pkcs11/
    ├── signWithToken.js       # PKCS#11 token signing
    └── createPkcs7Signature.js # PKCS#7 DER encoding
```

## How to Use

```bash
# Install dependencies
npm install

# Run the signing process
node index.js
```

This will create three files:
- `unsigned.pdf` - Original PDF
- `placeholder.pdf` - PDF with signature placeholder
- `signed.pdf` - Final signed PDF

## Configuration

Edit the PIN in `pkcs11/signWithToken.js`:
```javascript
const PIN = "@Multicatering2"; // Change this to your eToken PIN
```

## Dependencies

- `pdfkit` - PDF creation
- `pkcs11js` - PKCS#11 interface for eToken
- `node-forge` - Cryptographic operations

## How It Works

1. **Create PDF** - Generates a simple PDF with pdfkit
2. **Add Placeholder** - Adds a signature object with an empty placeholder
3. **Compute Hash** - Calculates SHA256 hash of PDF content
4. **Sign** - Uses eToken to create RSA-2048 signature
5. **Wrap Signature** - Encodes signature in PKCS#7 DER format
6. **Insert Signature** - Replaces placeholder with actual signature

The result is a digitally signed PDF that can be validated with the eToken's certificate.

## Important Notes

- The signature uses RSA-2048 with SHA256
- Signature placeholder is 8192 bytes (16384 hex characters)
- ByteRange is automatically calculated to exclude the signature
- xref table is rebuilt to maintain PDF structure integrity
