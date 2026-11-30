const PoseLabFeatures = (() => {
  const pushupColumns = [
    'elbow_angle', 'shoulder_y', 'elbow_y', 'wrist_y', 'shoulder_wrist_dy',
    'elbow_shoulder_dy', 'shoulder_wrist_dx', 'elbow_wrist_dx'
  ];
  const armJoints = { left: [5, 7, 9], right: [6, 8, 10] };
  const formats = {
    body: BODY_POSE_FORMAT,
    pushup: { version: 'knee-pushup-8-features-v1-arm', columns: pushupColumns }
  };

  function pushupInputs(pose, video) {
    // cash의 푸시업 실습과 본게임이 사용하는 8개 특징의 순서를 유지합니다.
    return selectPoseFeatures(pose, video, armJoints, .24, ([shoulder, elbow, wrist], { width, height }) => {
      if (Math.hypot(shoulder.x - elbow.x, shoulder.y - elbow.y) < 10 ||
          Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) < 10) return null;
      return [
        poseJointAngle(shoulder, elbow, wrist) / 180,
        shoulder.y / height,
        elbow.y / height,
        wrist.y / height,
        (shoulder.y - wrist.y) / height,
        Math.abs(elbow.y - shoulder.y) / height,
        Math.abs(shoulder.x - wrist.x) / width,
        Math.abs(elbow.x - wrist.x) / width
      ];
    })?.inputs || null;
  }

  return { formats, bodyInputs: bodyPoseInputs, pushupInputs };
})();
