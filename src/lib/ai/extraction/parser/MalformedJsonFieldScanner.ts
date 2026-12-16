// 畸形 JSON 恢复共用的字段边界扫描器，不解析或修改业务值。

/**
 * 在局部范围内查找符合 JSON 键格式的字段起点。
 * @param text 模型返回的原始文本。
 * @param fieldName 需要定位的稳定字段名。
 * @param fromIndex 局部搜索起点。
 * @param beforeIndex 局部搜索终点。
 */
export const findMalformedJsonFieldToken = (
  text: string,
  fieldName: string,
  fromIndex: number,
  beforeIndex = text.length
): number | null => {
  const fieldToken = `"${fieldName}"`;
  let fieldIndex = text.indexOf(fieldToken, fromIndex);

  while (fieldIndex >= 0 && fieldIndex < beforeIndex) {
    let colonIndex = fieldIndex + fieldToken.length;
    while (/\s/u.test(text[colonIndex] ?? '')) {
      colonIndex += 1;
    }
    if (text[colonIndex] === ':') {
      return fieldIndex;
    }
    fieldIndex = text.indexOf(fieldToken, fieldIndex + fieldToken.length);
  }
  return null;
};

/**
 * 在局部范围内查找具名对象值的左花括号。
 * @param text 模型返回的原始文本。
 * @param fieldName 需要定位的对象字段名。
 * @param fromIndex 局部搜索起点。
 * @param beforeIndex 局部搜索终点。
 */
export const findMalformedJsonObjectStart = (
  text: string,
  fieldName: string,
  fromIndex: number,
  beforeIndex = text.length
): number | null => {
  let fieldIndex = findMalformedJsonFieldToken(
    text,
    fieldName,
    fromIndex,
    beforeIndex
  );
  const fieldTokenLength = fieldName.length + 2;

  while (fieldIndex !== null) {
    let valueIndex = fieldIndex + fieldTokenLength;
    while (/\s/u.test(text[valueIndex] ?? '')) {
      valueIndex += 1;
    }
    valueIndex += 1;
    while (/\s/u.test(text[valueIndex] ?? '')) {
      valueIndex += 1;
    }
    if (valueIndex < beforeIndex && text[valueIndex] === '{') {
      return valueIndex;
    }
    fieldIndex = findMalformedJsonFieldToken(
      text,
      fieldName,
      fieldIndex + fieldTokenLength,
      beforeIndex
    );
  }
  return null;
};
