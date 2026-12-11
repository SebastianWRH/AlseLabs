// Parser compartido para streams SSE; no interpreta HTML ni ejecuta contenido.
export async function* readEvents(stream, signal) {
  if (!stream) throw new Error('Missing stream');
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  function parse(frame) {
    let event = 'message';
    const data = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    return data.length ? { event, data: data.join('\n') } : null;
  }
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      buffer = buffer.replace(/\r\n/g, '\n');
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (frame.length > 65536) throw new Error('SSE frame too large');
        const parsed = parse(frame);
        if (parsed) yield parsed;
      }
      if (buffer.length > 65536) throw new Error('SSE frame too large');
      if (done) {
        const tail = parse(buffer);
        if (tail) yield tail;
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
