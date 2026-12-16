<!-- Logger policy for sensitive data handling and usage boundaries. -->
# Logger Policy (Sensitive Data)

Do not log any of the following at any log level:

- Raw audio data (buffers/base64/blobs/arrays)
- Full STT transcripts
- Full OCR extracted text
- Raw user input (uncropped/unsanitized)
- API keys, tokens, secrets, or authorization headers
- Cookies or session identifiers
- Any data that could identify a user or reveal private content

Note:
- The logger implementation performs minimal redaction on obvious field names
  (e.g. token/secret/password/authorization/cookie/session).
- This is not a full privacy scanner; avoid passing sensitive data at the call site.
