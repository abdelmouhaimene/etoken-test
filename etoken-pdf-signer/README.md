# eToken PDF Signer - Attestation de Travail

This solution signs PDF documents (specifically "Attestation de Travail") using a certificate stored in an eToken hardware security module via PKCS#11.

## Features

- ✅ Generates professional "Attestation de Travail" PDFs
- ✅ Signs PDFs using eToken certificate via PKCS#11
- ✅ Compatible with `@signpdf/signpdf` library
- ✅ Proper resource cleanup and error handling
- ✅ Configurable PIN, DLL path, and certificate index

## Project Structure

```
etoken-pdf-signer/
├── index.js           # Main entry point
├── pdfGenerator.js    # PDF generation and signing logic
├── tokenSigner.js     # Custom ETokenSigner class for PKCS#11
└── README.md          # This file
```

## How It Works

1. **PDF Generation**: Creates an "Attestation de Travail" PDF using PDFKit
2. **Placeholder Addition**: Adds a digital signature placeholder to the PDF
3. **eToken Connection**: Connects to the eToken via PKCS#11
4. **Certificate Retrieval**: Retrieves the certificate from the token
5. **Signing**: Signs the PDF data using the token's private key
6. **Embedding**: Embeds the signature in the PDF using @signpdf/signpdf

## Usage

### Basic Usage

```bash
node index.js
```

This will:
- Generate an "Attestation de Travail" PDF
- Sign it with your eToken certificate
- Save it as `attestation_signed.pdf`

### Programmatic Usage

```javascript
const { generateAtPdf } = require('./pdfGenerator');

async function example() {
    // Use default settings
    const signedPdf = await generateAtPdf();
    
    // Or customize settings
    const signedPdf = await generateAtPdf(
        "@Multicatering2",                      // PIN
        "C:/Windows/System32/eTPKCS11.dll",     // DLL path
        3                                        // Certificate index
    );
    
    // Save to file
    require('fs').writeFileSync('output.pdf', signedPdf);
}
```

## Configuration

### PIN
Default: `@Multicatering2`

Change in `index.js`:
```javascript
const PIN = "your_pin_here";
```

### eToken Driver (DLL Path)
Default: `C:/Windows/System32/eTPKCS11.dll`

Change in `index.js`:
```javascript
const DLL_PATH = "path/to/your/pkcs11.dll";
```

### Certificate Index
Default: `3` (4th certificate in the token)

Change in `index.js`:
```javascript
const CERT_INDEX = 0; // Use first certificate
```

## Dependencies

All dependencies are already installed in the parent project:

```json
{
  "@signpdf/placeholder-pdfkit010": "^3.2.5",
  "@signpdf/signpdf": "^3.2.5",
  "node-forge": "^1.3.1",
  "pdfkit": "^0.10.0",
  "pkcs11js": "^2.1.6"
}
```

## Output

When successful, you'll see:

```
╔════════════════════════════════════════════════════════╗
║   eToken PDF Signer - Attestation de Travail          ║
╚════════════════════════════════════════════════════════╝

=== Starting PDF Generation and Signing ===
Adding signature placeholder...
PDF with placeholder created successfully

=== Initializing eToken Signer ===
Initializing eToken connection...
Logging into eToken...
Finding private key...
Finding certificate...
Found 4 certificate(s)
Using certificate at index 3
Certificate subject: ...
eToken initialized successfully!

=== Signing PDF ===
Signing data with eToken (XXXX bytes)...
Signature created (256 bytes)
✓ PDF signed successfully with eToken!

Cleaning up eToken connection...

╔════════════════════════════════════════════════════════╗
║                    SUCCESS!                            ║
╚════════════════════════════════════════════════════════╝

Signed PDF saved to: ...\attestation_signed.pdf
File size: XX.XX KB
```

## Architecture

### ETokenSigner Class

The `ETokenSigner` class implements the interface required by `@signpdf/signpdf`:

- `getCertificate()`: Returns the certificate in DER format
- `sign(data)`: Signs data using the eToken's private key

It handles:
- PKCS#11 initialization and cleanup
- Session management
- Private key and certificate retrieval
- SHA-256 hashing
- RSA PKCS#1 v1.5 signing

### PDF Generation

The `pdfGenerator.js` module:
- Creates the PDF document with PDFKit
- Adds signature placeholder using `@signpdf/placeholder-pdfkit010`
- Initializes the ETokenSigner
- Signs the PDF using `@signpdf/signpdf`
- Handles cleanup

## Troubleshooting

### Error: "No token found"
- Ensure the eToken is plugged in
- Check if the eToken driver is installed
- Verify the DLL path is correct

### Error: "No certificate found in token"
- The token may not have certificates
- Try different certificate indices (0, 1, 2, 3...)
- Check token contents with `node ../index4.js`

### Error: "No private key found"
- The private key may not be on the token
- Verify token initialization
- Check token permissions

### Error: "Login failed"
- Verify the PIN is correct
- Check if the token is locked
- Try unlocking the token first

## Security Notes

- The PIN is currently hardcoded in `index.js`
- For production, use environment variables:
  ```javascript
  const PIN = process.env.ETOKEN_PIN || "@Multicatering2";
  ```
- The eToken connection is properly cleaned up after signing
- Private keys never leave the hardware token

## Comparison with P12 Signing

### P12 (Previous Method)
- Certificate stored in a file
- Private key can be extracted
- Less secure
- Easier to use

### eToken (This Method)
- Certificate stored in hardware
- Private key cannot be extracted
- More secure
- Requires hardware token

## Files in This Folder

- **index.js** - Main entry point, run this to sign a PDF
- **pdfGenerator.js** - PDF generation and signing logic
- **tokenSigner.js** - ETokenSigner class (PKCS#11 interface)
- **verify.js** - Verify signed PDFs
- **example.js** - Usage examples
- **QUICKSTART.md** - Quick start guide
- **README.md** - This file

## Testing

The solution has been tested and works successfully:

```
✓ PDF generation: Working
✓ eToken connection: Working
✓ Certificate retrieval: Working
✓ PDF signing: Working
✓ Signature embedding: Working
```

Sample output:
```
Signed PDF saved to: ...\attestation_signed.pdf
File size: 18.24 KB
```

## Next Steps

1. **Test with Adobe Acrobat Reader**: Open the signed PDF in Adobe Acrobat Reader to verify the signature
2. **Customize the PDF**: Edit `pdfGenerator.js` to change the PDF content
3. **Integrate into your app**: Use `generateAtPdf()` as a module in your application

## Success! ✅

Your PDF signing solution with eToken is ready to use!
