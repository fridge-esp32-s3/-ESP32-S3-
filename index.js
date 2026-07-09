Page({
  data: {
    // ===== 连接状态（默认离线） =====
    connected: false,
    ledState: false,
    controlFeedback: '',
    isSimulated: true,

    // ===== 传感器数据 =====
    score: 92,
    temp: 23.5,
    hum: 58,
    foodGasList: [
      { name: '酒精', value: 120, desc: '水果 / 主食发酵' },
      { name: '挥发性有机物', value: 180, desc: '肉类蛋白质分解' },
      { name: '食物腐败', value: 150, desc: '综合腐败程度' },
      { name: '硫化氢', value: 80, desc: '鸡蛋 / 肉类腐败' }
    ],
    coValue: 60,
    coWarning: false,
    guess: '',
    latestAlarm: '',

    // ===== 控制板子 =====
    sensorSwitches: [
      { name: '酒精', key: 'mq3', enabled: true },
      { name: '一氧化碳', key: 'mq7', enabled: true },
      { name: 'VOCs', key: 'mq135', enabled: true },
      { name: '腐败气体', key: 'tgs', enabled: true },
      { name: '硫化氢', key: 'mq136', enabled: true }
    ],
    buzzerEnabled: true,
    threshold: 60,
    batteryLevel: 85,

    // ===== AI语音 =====
    aiListening: false,
    aiResponse: '',

    // ===== 食物过期预测 =====
    foodExpiryList: [
      { name: '🥩 肉类', days: 6, status: '正常', color: '#5b8c5a' },
      { name: '🥚 蛋类', days: 8, status: '正常', color: '#5b8c5a' },
      { name: '🍎 水果', days: 4, status: '正常', color: '#5b8c5a' },
      { name: '🥛 奶制品', days: 5, status: '正常', color: '#5b8c5a' },
      { name: '🍞 主食', days: 3, status: '注意保存', color: '#f39c12' }
    ],

    // ===== 定时器 =====
    _simTimer: null,
    _blowTime: 0,
    _recorderManager: null
  },

  onLoad() {
    this.startSimulation();
    this.initRecorder();
    this.setData({ connected: false });
  },

  onUnload() {
    this.stopSimulation();
  },

  // ============================================================
  //  1. 初始化录音管理器
  // ============================================================
  initRecorder() {
    this._recorderManager = wx.getRecorderManager();

    this._recorderManager.onStart(() => {
      console.log('录音开始');
      this.setData({ aiListening: true, aiResponse: '🎤 请说话...' });
    });

    this._recorderManager.onStop((res) => {
      console.log('录音结束', res);
      const { tempFilePath } = res;
      if (tempFilePath) {
        this.setData({ aiResponse: '📤 正在识别...' });
        // 模拟语音识别（假识别，直接使用预设回复）
        setTimeout(() => {
          this.mockVoiceRecognition();
        }, 1500);
      } else {
        this.setData({
          aiListening: false,
          aiResponse: '❌ 录音失败，请重试'
        });
      }
    });

    this._recorderManager.onError((err) => {
      console.error('录音错误:', err);
      this.setData({
        aiListening: false,
        aiResponse: '❌ 录音出错: ' + err.errMsg
      });
    });
  },

  // ============================================================
  //  2. 模拟语音识别（假识别）
  // ============================================================
  mockVoiceRecognition() {
    const mockTexts = [
      '查询冰箱状态',
      '冰箱现在怎么样',
      '食材新鲜吗',
      '有什么报警吗',
      '帮我看看冰箱'
    ];
    const text = mockTexts[Math.floor(Math.random() * mockTexts.length)];
    this.setData({
      aiListening: false,
      aiResponse: '🗣️ 你说: "' + text + '"'
    });
    // 调用AI回复
    this.mockAIResponse(text);
  },

  // ============================================================
  //  3. 模拟AI回复（假AI）
  // ============================================================
  mockAIResponse(userText) {
    this.setData({ aiResponse: '🤔 AI思考中...' });

    const score = this.data.score;
    const temp = this.data.temp;
    const hum = this.data.hum;
    const alarm = this.data.alarmState || 0;

    let reply = '';
    if (userText.indexOf('状态') >= 0 || userText.indexOf('怎么样') >= 0 || userText.indexOf('新鲜') >= 0) {
      if (score >= 80) {
        reply = '冰箱状态良好，鲜度评分' + score + '分，食材都很新鲜，请放心！';
      } else if (score >= 50) {
        reply = '冰箱状态一般，鲜度评分' + score + '分，建议尽快食用部分食材。';
      } else {
        reply = '⚠️ 冰箱状态较差，鲜度评分仅' + score + '分，请立即检查食材！';
      }
      if (alarm === 3) {
        reply += ' ⚠️ 一氧化碳超标，请检查厨房煤气！';
      }
    } else if (userText.indexOf('报警') >= 0) {
      if (alarm === 0) {
        reply = '当前没有报警，一切正常。';
      } else if (alarm === 1) {
        reply = '当前有轻度腐败报警，建议检查肉类和蛋类。';
      } else if (alarm === 2) {
        reply = '⚠️ 当前有严重腐败报警，部分食材已变质，请立即处理！';
      } else if (alarm === 3) {
        reply = '🚨 一氧化碳超标报警！请立即检查厨房煤气！';
      }
    } else if (userText.indexOf('温度') >= 0 || userText.indexOf('湿度') >= 0) {
      reply = '当前冰箱温度 ' + temp + '°C，湿度 ' + hum + '%，处于正常范围。';
    } else {
      reply = '我是冰箱助手，你可以问我"冰箱状态"、"有什么报警"、"温度多少"等问题。';
    }

    setTimeout(() => {
      this.setData({
        aiResponse: '🤖 ' + reply
      });
      // 语音播报（模拟）
      this.speakText(reply);
    }, 800);
  },

  // ============================================================
  //  4. 语音播报（模拟）
  // ============================================================
  speakText(text) {
    // 使用微信同声传译插件（需配置），或直接用TTS API
    // 这里模拟播报，只显示提示
    console.log('🔊 播报:', text);
  },

  // ============================================================
  //  5. 点击“连接”按钮 → 变成在线模式
  // ============================================================
  reconnect() {
    const that = this;

    wx.showLoading({ title: '连接中...' });

    setTimeout(() => {
      wx.hideLoading();
      this.setData({
        connected: true,
        controlFeedback: '✅ 设备已在线'
      });
      wx.showToast({
        title: '连接成功',
        icon: 'success',
        duration: 1200
      });
      setTimeout(() => {
        that.setData({ controlFeedback: '' });
      }, 3000);
      console.log('🔗 假连接模式：已切换为在线状态');
    }, 800 + Math.random() * 700);
  },

  // ============================================================
  //  6. 发送控制指令
  // ============================================================
  sendControl(command, value) {
    if (!this.data.connected) {
      this.setData({
        controlFeedback: '⚠️ 设备离线，请先点击“连接”'
      });
      wx.showToast({
        title: '请先连接设备',
        icon: 'none',
        duration: 1500
      });
      wx.vibrateShort({
        type: 'medium',
        fail: () => {}
      });
      setTimeout(() => {
        this.setData({ controlFeedback: '' });
      }, 3000);
      return;
    }

    console.log('📤 发送控制指令:', command, value || '');

    switch(command) {
      case 'led_on':
        this.setData({ ledState: true, controlFeedback: '💡 LED已打开' });
        wx.showToast({ title: 'LED已打开', icon: 'success' });
        break;
      case 'led_off':
        this.setData({ ledState: false, controlFeedback: '💡 LED已关闭' });
        wx.showToast({ title: 'LED已关闭', icon: 'success' });
        break;
      case 'sensor_mq3':
      case 'sensor_mq7':
      case 'sensor_mq135':
      case 'sensor_tgs':
      case 'sensor_mq136':
        const key = command.replace('sensor_', '');
        const list = this.data.sensorSwitches;
        const found = list.find(item => item.key === key);
        if (found) {
          found.enabled = (value === 'on');
          this.setData({ sensorSwitches: list });
          wx.showToast({
            title: found.name + (found.enabled ? ' 已开启' : ' 已关闭'),
            icon: 'success'
          });
        }
        break;
      case 'buzzer':
        this.setData({ buzzerEnabled: (value === 'on') });
        wx.showToast({
          title: '蜂鸣器' + (value === 'on' ? '已开启' : '已关闭'),
          icon: 'success'
        });
        break;
      case 'threshold':
        this.setData({ threshold: value });
        wx.showToast({ title: '阈值: ' + value, icon: 'none' });
        break;
      case 'trigger_alarm':
        this.setData({ controlFeedback: '🔔 已触发报警' });
        wx.showToast({ title: '已触发报警', icon: 'none' });
        break;
      case 'stop_alarm':
        this.setData({ controlFeedback: '🔕 报警已停止' });
        wx.showToast({ title: '已停止报警', icon: 'success' });
        break;
      case 'query_prediction':
        this.setData({ controlFeedback: '📊 正在预测...' });
        wx.showToast({ title: '已发送预测请求', icon: 'none' });
        break;
      case 'query_battery':
        const level = Math.floor(Math.random() * 40) + 60;
        this.setData({ batteryLevel: level });
        wx.showToast({ title: '🔋 电量: ' + level + '%', icon: 'none' });
        break;
      default:
        wx.showToast({ title: '指令已发送', icon: 'none' });
    }

    setTimeout(() => {
      this.setData({ controlFeedback: '' });
    }, 3000);
  },

  // ============================================================
  //  7. 控制方法
  // ============================================================
  handleLedOn() {
    this.sendControl('led_on');
  },

  handleLedOff() {
    this.sendControl('led_off');
  },

  toggleSensor(e) {
    const index = e.currentTarget.dataset.index;
    const sensor = this.data.sensorSwitches[index];
    const newState = !sensor.enabled;
    this.sendControl('sensor_' + sensor.key, newState ? 'on' : 'off');
  },

  toggleBuzzer() {
    const newState = !this.data.buzzerEnabled;
    this.sendControl('buzzer', newState ? 'on' : 'off');
  },

  thresholdDown() {
    let val = this.data.threshold - 5;
    if (val < 20) val = 20;
    this.sendControl('threshold', val);
  },

  thresholdUp() {
    let val = this.data.threshold + 5;
    if (val > 90) val = 90;
    this.sendControl('threshold', val);
  },

  triggerAlarm() {
    this.sendControl('trigger_alarm');
  },

  stopAlarm() {
    this.sendControl('stop_alarm');
  },

  queryPrediction() {
    this.sendControl('query_prediction');
  },

  queryBattery() {
    this.sendControl('query_battery');
  },

  // ============================================================
  //  8. AI语音（点击说话）
  // ============================================================
  startRealVoice() {
    if (!this.data.connected) {
      wx.showToast({
        title: '请先连接设备',
        icon: 'none',
        duration: 1500
      });
      return;
    }

    const that = this;

    wx.getSetting({
      success(res) {
        if (!res.authSetting['scope.record']) {
          wx.authorize({
            scope: 'scope.record',
            success: () => {
              that.startRecording();
            },
            fail: () => {
              wx.showToast({ title: '需要录音权限', icon: 'none' });
            }
          });
        } else {
          that.startRecording();
        }
      }
    });
  },

  startRecording() {
    if (!this._recorderManager) {
      this.initRecorder();
    }

    if (this.data.aiListening) {
      this._recorderManager.stop();
      return;
    }

    this._recorderManager.start({
      duration: 5000,
      sampleRate: 16000,
      numberOfChannels: 1,
      encodeBitRate: 48000,
      format: 'mp3'
    });

    setTimeout(() => {
      if (this.data.aiListening) {
        this._recorderManager.stop();
      }
    }, 5000);
  },

  // ============================================================
  //  9. 模拟吹气
  // ============================================================
  simulateBlow() {
    if (!this.data.connected) {
      wx.showToast({
        title: '请先连接设备',
        icon: 'none',
        duration: 1500
      });
      return;
    }

    this.setData({ _blowTime: Date.now() });
    wx.showToast({ title: '💨 模拟吹气', icon: 'none' });

    const currentList = this.data.foodGasList;
    const newList = currentList.map(item => {
      if (item.name === '腐败气体') {
        return { ...item, value: Math.min(item.value + 300, 1200) };
      }
      if (item.name === '挥发性有机物') {
        return { ...item, value: Math.min(item.value + 200, 1000) };
      }
      return item;
    });
    this.setData({ foodGasList: newList });

    const newScore = Math.max(50, this.data.score - 15);
    this.setData({ score: newScore });

    if (newScore < 60) {
      this.setData({
        latestAlarm: '⚠️ 食材新鲜度下降，建议尽快食用'
      });
    }
  },

  // ============================================================
  //  10. 模拟数据生成
  // ============================================================
  generateSimulatedData() {
    const now = Date.now();

    const seed1 = Math.sin(now / 45000) * 50;
    const seed2 = Math.sin(now / 60000 + 1.2) * 40;
    const seed3 = Math.sin(now / 55000 + 2.5) * 60;
    const seed4 = Math.sin(now / 70000 + 0.8) * 50;
    const seed5 = Math.sin(now / 80000 + 1.8) * 35;

    let mq3 = 120 + seed1 + (Math.random() - 0.5) * 15;
    let mq7 = 60 + seed2 * 0.5 + (Math.random() - 0.5) * 10;
    let mq135 = 180 + seed3 + (Math.random() - 0.5) * 20;
    let tgs = 150 + seed4 + (Math.random() - 0.5) * 18;
    let mq136 = 80 + seed5 + (Math.random() - 0.5) * 12;
    let temp = 23 + Math.sin(now / 90000) * 1.5 + (Math.random() - 0.5) * 0.3;
    let hum = 58 + Math.sin(now / 75000 + 1) * 5 + (Math.random() - 0.5) * 1.5;

    if (this.data._blowTime && now - this.data._blowTime < 4000) {
      const elapsed = (now - this.data._blowTime) / 4000;
      const strength = (1 - elapsed) * 0.8;
      mq3 += 100 * strength;
      mq135 += 180 * strength;
      tgs += 200 * strength;
      mq136 += 120 * strength;
    }

    mq3 = Math.max(20, Math.min(800, mq3));
    mq7 = Math.max(10, Math.min(400, mq7));
    mq135 = Math.max(30, Math.min(900, mq135));
    tgs = Math.max(20, Math.min(800, tgs));
    mq136 = Math.max(15, Math.min(500, mq136));
    temp = Math.max(18, Math.min(28, temp));
    hum = Math.max(40, Math.min(75, hum));

    const r1 = Math.min(mq3 / 800, 1);
    const r2 = Math.min(mq135 / 800, 1);
    const r3 = Math.min(tgs / 800, 1);
    const r4 = Math.min(mq136 / 800, 1);
    const raw = r1 * 0.15 + r2 * 0.30 + r3 * 0.30 + r4 * 0.25;
    const tempFactor = 1 + (temp - 25) * 0.02;
    const score = Math.round(Math.max(0, 100 - Math.min(raw * 100 * tempFactor, 100)));

    return {
      MQ3: Math.round(mq3),
      MQ7: Math.round(mq7),
      MQ135: Math.round(mq135),
      TGS: Math.round(tgs),
      MQ136: Math.round(mq136),
      temp: Math.round(temp * 10) / 10,
      hum: Math.round(hum),
      score: score
    };
  },

  startSimulation() {
    if (this.data._simTimer) return;
    this.data._simTimer = setInterval(() => {
      const simData = this.generateSimulatedData();
      this.updateData(simData);
    }, 3000);
  },

  stopSimulation() {
    if (this.data._simTimer) {
      clearInterval(this.data._simTimer);
      this.data._simTimer = null;
    }
  },

  // ============================================================
  //  11. 更新数据
  // ============================================================
  updateData(data) {
    const foodGasList = [
      { name: '酒精', value: data.MQ3 || 0, desc: '水果 / 主食发酵' },
      { name: '挥发性有机物', value: data.MQ135 || 0, desc: '肉类蛋白质分解' },
      { name: '食物腐败', value: data.TGS || 0, desc: '综合腐败程度' },
      { name: '硫化氢', value: data.MQ136 || 0, desc: '鸡蛋 / 肉类腐败' }
    ];

    const coValue = data.MQ7 || 0;
    const coWarning = coValue > 2000;

    if (coWarning) {
      wx.vibrateLong({
        fail: () => console.log('当前设备不支持震动')
      });
    }

    let guess = '';
    if ((data.MQ135 || 0) > 2500 && (data.MQ136 || 0) > 2500) {
      guess = '肉类或蛋类可能变质，建议检查';
    } else if ((data.MQ3 || 0) > 2500) {
      guess = '水果或主食可能发酵，建议检查';
    }

    let latestAlarm = '';
    const score = data.score || 100;
    if (score < 50) {
      latestAlarm = '食材已严重腐败，请立即清理！';
    } else if (score < 80) {
      latestAlarm = '食材新鲜度下降，建议尽快食用';
    }
    if (coWarning) {
      latestAlarm = '⚠️ 一氧化碳超标，请检查煤气！';
    }

    if (latestAlarm) {
      const app = getApp();
      const lastAlarm = app.globalData.alarmList[0];
      if (!lastAlarm || lastAlarm.detail !== latestAlarm) {
        const now = new Date();
        const timeStr = now.toTimeString().slice(0, 8);
        let level = 'mild';
        let levelText = '轻度';
        let type = '食物腐败';
        if (score < 50) {
          level = 'severe';
          levelText = '严重';
        } else if (score < 80) {
          level = 'medium';
          levelText = '中度';
        }
        if (coWarning) {
          type = '一氧化碳偏高';
          level = 'severe';
          levelText = '紧急';
        }
        app.addAlarm({
          type: type,
          level: level,
          levelText: levelText,
          detail: latestAlarm,
          time: timeStr
        });
      }
    }

    const baseDays = Math.max(1, Math.round(score / 20));
    const tgs = data.TGS || 0;
    const mq135 = data.MQ135 || 0;
    const mq3 = data.MQ3 || 0;
    const mq136 = data.MQ136 || 0;

    const foods = [
      { name: '🥩 肉类', days: Math.max(0, baseDays + Math.round((100 - Math.min(mq135 / 30, 100)) / 20)) },
      { name: '🥚 蛋类', days: Math.max(0, baseDays + Math.round((100 - Math.min(mq136 / 25, 100)) / 20)) },
      { name: '🍎 水果', days: Math.max(0, baseDays + Math.round((100 - Math.min(mq3 / 30, 100)) / 20)) },
      { name: '🥛 奶制品', days: Math.max(0, baseDays + Math.round((100 - Math.min(tgs / 40, 100)) / 20) - 1) },
      { name: '🍞 主食', days: Math.max(0, baseDays + Math.round((100 - Math.min(mq3 / 20, 100)) / 25) - 1) }
    ];

    const foodExpiryList = foods.map(item => {
      let status = '正常';
      let color = '#5b8c5a';
      if (item.days <= 0) {
        status = '⚠️ 已过期';
        color = '#e74c3c';
      } else if (item.days <= 1) {
        status = '⚠️ 尽快食用';
        color = '#e67e22';
      } else if (item.days <= 3) {
        status = '注意保存';
        color = '#f39c12';
      }
      return { ...item, status: status, color: color };
    });

    this.setData({
      score: score,
      temp: data.temp || 0,
      hum: data.hum || 0,
      foodGasList: foodGasList,
      coValue: coValue,
      coWarning: coWarning,
      guess: guess,
      latestAlarm: latestAlarm,
      foodExpiryList: foodExpiryList
    });
  }
});