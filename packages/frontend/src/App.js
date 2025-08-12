import React, { useState, useRef, useEffect } from 'react';

function App() {
  // Состояние для хранения WebSocket-соединения
  const [ws, setWs] = useState(null);
  // Состояние для хранения RTCPeerConnection (WebRTC-соединения)
  const [pc, setPc] = useState(null);
  // Ссылки на элементы <video> для локального и удалённого видео
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  // Идентификатор комнаты для видеоконференции (для теста фиксированный)
  const roomId = 'test-room';

  useEffect(() => {
    // Создаём WebSocket-соединение с сервером на ws://localhost:8080
    // WebSocket обеспечивает постоянное двунаправленное соединение для сигнализации
    const websocket = new WebSocket('ws://localhost:8080');
    setWs(websocket);

    // Создаём объект RTCPeerConnection для управления WebRTC-соединением
    // iceServers указывает STUN-сервер для обхода NAT (чтобы клиенты нашли друг друга)
    const peerConnection = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    setPc(peerConnection);

    // Запрашиваем доступ к камере и микрофону через getUserMedia
    // Это создаёт MediaStream с видео- и аудиодорожками
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      .then(stream => {
        // Привязываем локальный стрим к <video> элементу для отображения
        localVideoRef.current.srcObject = stream;
        // Добавляем треки (видео и аудио) в RTCPeerConnection для передачи
        stream.getTracks().forEach(track => peerConnection.addTrack(track, stream));
      })
      .catch(err => console.error('Media error:', err));

    // Обработчик события onicecandidate для RTCPeerConnection
    // Вызывается, когда WebRTC находит новый ICE-кандидат (сетевой путь для P2P)
    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        // Отправляем ICE-кандидат через WebSocket другому клиенту
        // Это нужно для установления P2P-соединения (например, через NAT)
        websocket.send(JSON.stringify({ type: 'ice', candidate: event.candidate }));
      }
    };

    // Обработчик события ontrack для RTCPeerConnection
    // Вызывается, когда получаем медиа-стрим (видео/аудио) от удалённого клиента
    peerConnection.ontrack = (event) => {
      // Привязываем удалённый стрим к <video> элементу для отображения
      remoteVideoRef.current.srcObject = event.streams[0];
    };

    // Обработчик входящих сообщений через WebSocket
    // WebSocket используется для сигнализации: обмена SDP и ICE-кандидатами
    websocket.onmessage = async (event) => {
      const data = JSON.parse(event.data);
      // Если получен SDP-offer (предложение от другого клиента)
      if (data.type === 'offer') {
        // Устанавливаем удалённое описание (offer) в RTCPeerConnection
        // Это инициализирует процесс согласования параметров соединения
        await peerConnection.setRemoteDescription(data.sdp);
        // Создаём SDP-answer (ответ) с нашими параметрами
        const answer = await peerConnection.createAnswer();
        // Устанавливаем локальное описание (answer) в RTCPeerConnection
        await peerConnection.setLocalDescription(answer);
        // Отправляем answer другому клиенту через WebSocket
        websocket.send(JSON.stringify({ type: 'answer', sdp: answer }));
      } 
      // Если получен SDP-answer (ответ от другого клиента)
      else if (data.type === 'answer') {
        // Устанавливаем удалённое описание (answer) в RTCPeerConnection
        // Это завершает согласование параметров P2P-соединения
        await peerConnection.setRemoteDescription(data.sdp);
      } 
      // Если получен ICE-кандидат
      else if (data.type === 'ice') {
        // Добавляем ICE-кандидат в RTCPeerConnection
        // Это помогает установить оптимальный сетевой путь для P2P
        await peerConnection.addIceCandidate(data.candidate);
      }
    };

    // Обработчик открытия WebSocket-соединения
    websocket.onopen = () => {
      // Отправляем команду 'join', чтобы присоединиться к комнате видеоконференции
      // Это регистрирует клиента на сервере для релея сообщений
      websocket.send(JSON.stringify({ action: 'join', roomId }));
    };

    // Очистка при размонтировании компонента
    return () => {
      // Закрываем WebSocket-соединение, чтобы избежать утечек
      websocket.close();
      // Закрываем RTCPeerConnection, чтобы освободить ресурсы
      peerConnection.close();
    };
  }, []);

  // Функция для начала видеозвонка
  const startCall = async () => {
    if (pc) {
      // Создаём SDP-offer (предложение) с параметрами нашего соединения
      const offer = await pc.createOffer();
      // Устанавливаем локальное описание (offer) в RTCPeerConnection
      await pc.setLocalDescription(offer);
      // Отправляем offer другому клиенту через WebSocket
      websocket.send(JSON.stringify({ type: 'offer', sdp: offer }));
    }
  };

  return (
    <div>
      <h1>Видеоконференция</h1>
      <button onClick={startCall}>Начать звонок</button>
      <div style={{ display: 'flex' }}>
        <video ref={localVideoRef} autoPlay muted playsInline style={{ width: '300px' }} />
        <video ref={remoteVideoRef} autoPlay playsInline style={{ width: '300px' }} />
      </div>
    </div>
  );
}

export default App;