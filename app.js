App({
  globalData: {
    alarmList: []
  },

  onLaunch() {
    // 初始化报警记录
    if (!this.globalData.alarmList) {
      this.globalData.alarmList = [];
    }
    
    // 从本地存储恢复报警记录
    try {
      const saved = wx.getStorageSync('alarmList');
      if (saved) {
        this.globalData.alarmList = saved;
      }
    } catch (e) {
      console.log('读取存储失败:', e);
    }
  },

  // 保存报警记录到本地存储
  saveAlarmList() {
    try {
      wx.setStorageSync('alarmList', this.globalData.alarmList);
    } catch (e) {
      console.log('保存存储失败:', e);
    }
  },

  // 添加报警记录
  addAlarm(record) {
    this.globalData.alarmList.unshift({
      ...record,
      id: Date.now()
    });
    
    // 最多保留50条记录
    if (this.globalData.alarmList.length > 50) {
      this.globalData.alarmList.length = 50;
    }
    
    this.saveAlarmList();
  },

  // 清空所有报警记录
  clearAlarm() {
    this.globalData.alarmList = [];
    this.saveAlarmList();
  }
});