'use strict';

const { fail } = require('../services/auth');
const v = require('../controllers/documentValidation');

exports.payload = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw fail('Object payload required', 400);

  return value;
};

exports.lessonId = (value) => v.sqlId(exports.payload(value).lessonId);

exports.signal = (value) => {
  const p = exports.payload(value);
  const lessonId = v.sqlId(p.lessonId);

  if (typeof p.to !== 'string' || !/^[\w-]{1,64}$/.test(p.to))
    throw fail('Invalid target peer', 400);

  let data;

  if (p.type === 'offer' || p.type === 'answer') {
    if (typeof p.data?.sdp !== 'string' || !p.data.sdp.trim() || p.data.sdp.length > 64000)
      throw fail('Invalid SDP', 400);

    data = { type: p.type, sdp: p.data.sdp };
  } else if (p.type === 'ice-candidate') {
    const candidate = exports.payload(p.data);

    if (
      typeof candidate.candidate !== 'string' ||
      candidate.candidate.length > 4096 ||
      (candidate.sdpMid != null &&
        (typeof candidate.sdpMid !== 'string' || candidate.sdpMid.length > 256)) ||
      (candidate.sdpMLineIndex != null &&
        (!Number.isInteger(candidate.sdpMLineIndex) ||
          candidate.sdpMLineIndex < 0 ||
          candidate.sdpMLineIndex > 65535)) ||
      (candidate.usernameFragment != null &&
        (typeof candidate.usernameFragment !== 'string' || candidate.usernameFragment.length > 256))
    )
      throw fail('Invalid ICE candidate', 400);

    data = {
      candidate: candidate.candidate,
      sdpMid: candidate.sdpMid ?? null,
      sdpMLineIndex: candidate.sdpMLineIndex ?? null,
      usernameFragment: candidate.usernameFragment ?? null,
    };
  } else throw fail('Unsupported signal type', 400);

  return { lessonId, to: p.to, type: p.type, data };
};
