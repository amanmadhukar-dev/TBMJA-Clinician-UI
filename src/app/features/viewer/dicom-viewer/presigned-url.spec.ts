import { isPresignedUrl } from './cornerstone-engine.service';

describe('isPresignedUrl', () => {
  it('recognises an S3 signed link, also behind the wadouri: prefix', () => {
    const url =
      'https://bucket.s3.ap-south-1.amazonaws.com/a/x.dcm?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc';
    expect(isPresignedUrl(url)).toBeTrue();
    expect(isPresignedUrl('wadouri:' + url)).toBeTrue();
  });

  it('leaves our own / unsigned URLs alone (they still get the Authorization header)', () => {
    expect(isPresignedUrl('https://api.example/files/1.dcm')).toBeFalse();
    expect(isPresignedUrl('wadouri:https://api.example/files/1.dcm?x=1')).toBeFalse();
    expect(isPresignedUrl(undefined)).toBeFalse();
  });
});
