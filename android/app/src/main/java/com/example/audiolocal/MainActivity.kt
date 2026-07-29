package com.example.audiolocal

import android.os.Bundle
import com.example.audiolocal.plugin.AudioLocalNativePlugin
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(AudioLocalNativePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
