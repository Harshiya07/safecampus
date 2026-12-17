package com.harshiya.safecampus;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SafetyPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
